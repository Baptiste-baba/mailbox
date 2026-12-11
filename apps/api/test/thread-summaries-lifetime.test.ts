import { setTimeout as wait } from 'node:timers/promises';
import { BATCH_TEXT_LIMIT } from '@mailbox/ai';
import { summaryEventSchema } from '@mailbox/shared';
import { describe, expect, it, vi } from 'vitest';
import { GENERATION_DELAY_MS } from '../src/summaries/summaries.service.ts';
import { readEventsOf } from './event-stream.ts';
import { startApi } from './start-api.ts';
import {
  KEPT_CONVERSATION,
  keptSummariesOfThread,
  messageSummariesOf,
  openSummaries,
  promptTextOf,
  readSummaries,
  type SummariesRequest,
  scriptConversation,
  scriptMessages,
} from './summaries-requests.ts';
import { useSummariesSuite } from './summaries-suite.ts';
import { insertTestMessage, insertTestThread } from './test-mail.ts';

// Long enough for a local api to see that its reader left.
const LEFT_FOR_GOOD_MS = 200;

const suite = useSummariesSuite();

function insertThread(messageCount: number): Promise<string> {
  return insertTestThread(suite.database, suite.mailboxId, {
    lastMessageAt: new Date(),
    messageCount,
  });
}

function open(threadId: string, request: SummariesRequest & { leaving?: AbortSignal } = {}) {
  return openSummaries(suite.api, suite.cookie, threadId, request);
}

function keptOf(threadId: string) {
  return keptSummariesOfThread(suite.database, threadId);
}

/** Leaves a stream once Claude received this many requests, then lets the api see it. */
async function leaveOnceAsked(leaving: AbortController, requestCount: number): Promise<void> {
  await vi.waitFor(() => expect(suite.claude.requests).toHaveLength(requestCount), {
    timeout: 2_000,
  });
  leaving.abort();
  await wait(LEFT_FOR_GOOD_MS);
}

describe('the summaries of a followed thread the reader leaves before the delay', () => {
  it('cost nothing', async () => {
    const threadId = await insertThread(3);
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2', 'm3']);
    await readSummaries(suite.api, suite.cookie, threadId, { ask: true });
    // A reply came since: the summaries of the conversation and of the reply are missing.
    await insertTestMessage(suite.database, threadId, { sentAt: new Date(Date.now() + 60_000) });
    const leaving = new AbortController();
    await open(threadId, { ask: false, leaving: leaving.signal });

    await wait(100);
    leaving.abort();
    await wait(GENERATION_DELAY_MS + 300);

    expect(suite.claude.requests).toHaveLength(2);
    // Those of the click alone: the conversation up to its third message, and the three messages.
    expect(await keptOf(threadId)).toHaveLength(4);
  });
});

describe('the summaries a reader asks for', () => {
  it('are asked of Claude at once, without the delay of a thread only opened', async () => {
    const threadId = await insertThread(1);
    scriptConversation(suite.claude);
    const askedAt = performance.now();
    const response = await open(threadId, { ask: true });

    await readEventsOf(response, summaryEventSchema);

    // After the delay, the request would come that long after the click at least. Sent at once, it
    // comes after a small part of it, a local request even on a loaded machine.
    expect(suite.claude.requests[0]?.receivedAt).toBeLessThan(askedAt + GENERATION_DELAY_MS);
  });

  it('go to their end and are kept when the reader leaves while Claude writes', async () => {
    const threadId = await insertThread(1);
    const answer = suite.claude.conversation.hold();
    scriptConversation(suite.claude);
    const leaving = new AbortController();
    await open(threadId, { ask: true, leaving: leaving.signal });

    await leaveOnceAsked(leaving, 1);
    expect(suite.claude.requests[0]?.signal?.aborted).toBe(false);
    answer();

    await vi.waitFor(async () => expect(await keptOf(threadId)).toHaveLength(1));
    expect(await readSummaries(suite.api, suite.cookie, threadId)).toEqual([KEPT_CONVERSATION]);
    expect(suite.claude.requests).toHaveLength(1);
  });
});

describe('the summaries of a long thread the reader leaves while Claude writes', () => {
  it('are made to the last batch, those started after the reader left included', async () => {
    const messageLength = 5_000;
    const perBatch = Math.floor(BATCH_TEXT_LIMIT / messageLength);
    const messageCount = perBatch + 1;
    const threadId = await insertTestThread(suite.database, suite.mailboxId, {
      lastMessageAt: new Date(),
      messageCount,
      messageText: 'x'.repeat(messageLength),
    });
    const refs = Array.from({ length: messageCount }, (_, index) => `m${index + 1}`);
    scriptConversation(suite.claude);
    const answer = suite.claude.messages.hold();
    scriptMessages(suite.claude, refs.slice(0, perBatch));
    scriptMessages(suite.claude, refs.slice(perBatch));
    const leaving = new AbortController();
    await open(threadId, { ask: true, leaving: leaving.signal });

    // The conversation and the first batch: the second waits for the first to be answered.
    await leaveOnceAsked(leaving, 2);
    answer();

    await vi.waitFor(async () => expect(await keptOf(threadId)).toHaveLength(messageCount + 1));
    expect(suite.claude.messages.requests).toHaveLength(2);
  });
});

describe('the summaries of a followed thread the reader leaves during its update', () => {
  it('go to their end and are kept', async () => {
    const threadId = await insertThread(2);
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2']);
    await readSummaries(suite.api, suite.cookie, threadId, { ask: true });
    const replyId = await insertTestMessage(suite.database, threadId, {
      sentAt: new Date(Date.now() + 60_000),
    });
    const answers = [suite.claude.conversation.hold(), suite.claude.messages.hold()];
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m3']);
    const leaving = new AbortController();
    await open(threadId, { leaving: leaving.signal });

    await leaveOnceAsked(leaving, 4);
    expect(suite.claude.requests.some((request) => request.signal?.aborted)).toBe(false);
    for (const answer of answers) answer();

    const madeForTheReply = [
      expect.objectContaining({ kind: 'conversation', messageId: replyId }),
      expect.objectContaining({ kind: 'message', messageId: replyId }),
    ];
    await vi.waitFor(async () =>
      expect(await keptOf(threadId)).toEqual(expect.arrayContaining(madeForTheReply)),
    );
    const events = await readSummaries(suite.api, suite.cookie, threadId);
    expect(messageSummariesOf(events).get(replyId)).toBe('Résumé de m3.');
    expect(suite.claude.requests).toHaveLength(4);
  });
});

describe('the summaries of a thread being summarized, asked for again', () => {
  it('cost no second call, and are told once kept', async () => {
    const threadId = await insertThread(1);
    const answer = suite.claude.conversation.hold();
    scriptConversation(suite.claude);
    const first = await open(threadId, { ask: true });
    await vi.waitFor(() => expect(suite.claude.requests).toHaveLength(1));
    const second = await open(threadId, { ask: true });

    answer();

    expect(await readEventsOf(second, summaryEventSchema)).toEqual([KEPT_CONVERSATION]);
    expect(await readEventsOf(first, summaryEventSchema)).toContainEqual(KEPT_CONVERSATION);
    expect(suite.claude.requests).toHaveLength(1);
  });
});

describe('the summaries of a thread being summarized, opened without asking', () => {
  it('are told once kept, without a second call', async () => {
    const threadId = await insertThread(1);
    const answer = suite.claude.conversation.hold();
    scriptConversation(suite.claude);
    const click = await open(threadId, { ask: true });
    await vi.waitFor(() => expect(suite.claude.requests).toHaveLength(1));
    const opening = await open(threadId);

    answer();

    expect(await readEventsOf(opening, summaryEventSchema)).toEqual([KEPT_CONVERSATION]);
    await readEventsOf(click, summaryEventSchema);
    expect(suite.claude.requests).toHaveLength(1);
  });

  it('then have what a reply left missing made, and that alone', async () => {
    const threadId = await insertThread(3);
    const answers = [suite.claude.conversation.hold(), suite.claude.messages.hold()];
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2', 'm3']);
    const click = await open(threadId, { ask: true });
    await vi.waitFor(() => expect(suite.claude.requests).toHaveLength(2));
    const replyId = await insertTestMessage(suite.database, threadId, {
      sentAt: new Date(Date.now() + 60_000),
    });
    const opening = await open(threadId);
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m4']);

    for (const answer of answers) answer();

    const events = await readEventsOf(opening, summaryEventSchema);
    await readEventsOf(click, summaryEventSchema);
    expect(messageSummariesOf(events).get(replyId)).toBe('Résumé de m4.');
    expect(messageSummariesOf(events).size).toBe(4);
    expect(promptTextOf(suite.claude.messages.requests[1])).toContain('Summarize the messages m4.');
    expect(suite.claude.requests).toHaveLength(4);
  });
});

describe('the summaries of a thread whose generation failed', () => {
  it('are made again by a new opening', async () => {
    const threadId = await insertThread(1);
    suite.claude.conversation.fail(402, 'billing_error');
    await readSummaries(suite.api, suite.cookie, threadId, { ask: true });
    scriptConversation(suite.claude);

    const events = await readSummaries(suite.api, suite.cookie, threadId, { ask: true });

    expect(events).toContainEqual(KEPT_CONVERSATION);
    expect(suite.claude.requests).toHaveLength(2);
  });
});

describe('the summaries of a thread when the api stops', () => {
  it('are cut, and nothing kept', async () => {
    const stopping = await startApi({ ANTHROPIC_API_KEY: 'test-key' });
    const threadId = await insertThread(1);
    suite.claude.conversation.reply(['<resume>Camille '], 'stall');
    const response = await openSummaries(stopping, suite.cookie, threadId, { ask: true });
    await vi.waitFor(() => expect(suite.claude.requests).toHaveLength(1));

    await stopping.close();

    expect(suite.claude.requests[0]?.signal?.aborted).toBe(true);
    expect(await keptOf(threadId)).toEqual([]);
    await response.body?.cancel();
  });
});
