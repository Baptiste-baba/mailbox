import { randomUUID } from 'node:crypto';
import { CONVERSATION_SUMMARY, MESSAGE_SUMMARIES } from '@mailbox/ai';
import { aiSummary, message } from '@mailbox/db';
import { errorResponseSchema } from '@mailbox/shared';
import { eq, inArray, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { GENERATION_DELAY_MS } from '../src/summaries/summaries.service.ts';
import { startApi } from './start-api.ts';
import {
  KEPT_CONVERSATION,
  keptSummaries,
  messageSummariesOf,
  promptTextOf,
  readSummaries,
  SCRIPTED_SUMMARY,
  scriptConversation,
  scriptMessages,
  summariesUrl,
} from './summaries-requests.ts';
import { useSummariesSuite } from './summaries-suite.ts';
import { insertTestMessage, insertTestThread, storedMessageIds } from './test-mail.ts';

const LAST_MESSAGE_AT = new Date('2026-12-01T10:00:00.000Z');
const PROMPTS = { conversation: CONVERSATION_SUMMARY, message: MESSAGE_SUMMARIES };

const suite = useSummariesSuite();

function insertThread(messageCount: number): Promise<string> {
  return insertTestThread(suite.database, suite.mailboxId, {
    lastMessageAt: LAST_MESSAGE_AT,
    messageCount,
  });
}

/** Opens a thread: its summaries come by themselves once it is followed. */
function open(threadId: string) {
  return readSummaries(suite.api, suite.cookie, threadId);
}

/** A click on « Résumer ». */
function summarize(threadId: string) {
  return readSummaries(suite.api, suite.cookie, threadId, { ask: true });
}

async function refusal(url: string) {
  const response = await fetch(url, { headers: { cookie: suite.cookie } });
  return { status: response.status, code: errorResponseSchema.parse(await response.json()).code };
}

describe('GET /api/threads/:threadId/summaries, refusals', () => {
  it('is closed to a visitor without a session', async () => {
    const response = await fetch(summariesUrl(suite.api, await insertThread(1)));

    expect(response.status).toBe(401);
  });

  it('answers THREAD_NOT_FOUND for a thread that does not exist', async () => {
    expect(await refusal(summariesUrl(suite.api, randomUUID()))).toEqual({
      status: 404,
      code: 'THREAD_NOT_FOUND',
    });
  });

  it('answers AI_NOT_CONFIGURED when the instance has no Anthropic key', async () => {
    const withoutKey = await startApi();
    try {
      expect(await refusal(summariesUrl(withoutKey, await insertThread(1)))).toEqual({
        status: 409,
        code: 'AI_NOT_CONFIGURED',
      });
    } finally {
      await withoutKey.close();
    }
  });

  it.each([
    ['missing', null],
    ['unknown', 'Mars/Olympus'],
  ])('answers VALIDATION_FAILED for a time zone that is %s', async (_case, timeZone) => {
    const url = summariesUrl(suite.api, await insertThread(1), { timeZone });

    expect(await refusal(url)).toEqual({ status: 400, code: 'VALIDATION_FAILED' });
  });
});

describe('the summaries of a thread never summarized', () => {
  it('are not requested when the thread is only opened, and Claude is not asked', async () => {
    const threadId = await insertThread(3);

    expect(await open(threadId)).toEqual([{ type: 'notRequested' }]);
    expect(suite.claude.requests).toEqual([]);
    expect(
      await keptSummaries(suite.database, await storedMessageIds(suite.database, threadId)),
    ).toEqual([]);
  });
});

describe('the summary of a mail alone', () => {
  it('is written as Claude streams it when asked for, then kept', async () => {
    const threadId = await insertThread(1);
    scriptConversation(suite.claude);

    const events = await summarize(threadId);

    expect(events).toEqual([
      { type: 'conversation', summary: 'Camille', expectedOfYou: null, complete: false },
      { ...KEPT_CONVERSATION, expectedOfYou: 'Valide-le', complete: false },
      { ...KEPT_CONVERSATION, complete: false },
      KEPT_CONVERSATION,
    ]);
    expect(suite.claude.requests).toHaveLength(1);
    const [messageId = ''] = await storedMessageIds(suite.database, threadId);
    expect(await keptSummaries(suite.database, [messageId])).toEqual([
      expect.objectContaining({
        kind: 'conversation',
        outcome: 'summarized',
        summary: SCRIPTED_SUMMARY,
      }),
    ]);
  });

  it('is told at once from what was kept on the next opening, without asking Claude', async () => {
    const threadId = await insertThread(1);
    scriptConversation(suite.claude);
    await summarize(threadId);

    const startedAt = performance.now();
    const events = await open(threadId);

    // With nothing to make, the stream ends without the delay a thread just shown waits: a local
    // request on a few rows takes a small part of it, even on a loaded machine.
    expect(performance.now() - startedAt).toBeLessThan(GENERATION_DELAY_MS);
    expect(events).toEqual([KEPT_CONVERSATION]);
    expect(suite.claude.requests).toHaveLength(1);
  });

  it('is kept missing when Claude declines to write it, and not asked for again', async () => {
    const threadId = await insertThread(1);
    suite.claude.conversation.refuse();

    expect(await summarize(threadId)).toEqual([{ type: 'conversationMissing' }]);
    expect(await open(threadId)).toEqual([{ type: 'conversationMissing' }]);
    expect(suite.claude.requests).toHaveLength(1);
  });
});

describe('the summaries of a conversation', () => {
  it('are made in two calls: the conversation, and every message at once', async () => {
    const threadId = await insertThread(3);
    const messageIds = await storedMessageIds(suite.database, threadId);
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2', 'm3']);

    const events = await summarize(threadId);

    expect(events).toContainEqual(
      expect.objectContaining({ type: 'conversation', complete: true }),
    );
    expect(messageSummariesOf(events)).toEqual(
      new Map(messageIds.map((id, index) => [id, `Résumé de m${index + 1}.`])),
    );
    expect(suite.claude.conversation.requests).toHaveLength(1);
    expect(suite.claude.messages.requests).toHaveLength(1);
    expect(await keptSummaries(suite.database, messageIds)).toHaveLength(4);
  });

  it('are told from what was kept when asked for again, without asking Claude', async () => {
    const threadId = await insertThread(3);
    const messageIds = await storedMessageIds(suite.database, threadId);
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2', 'm3']);
    await summarize(threadId);

    const startedAt = performance.now();
    const events = await summarize(threadId);

    expect(performance.now() - startedAt).toBeLessThan(GENERATION_DELAY_MS);
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual(KEPT_CONVERSATION);
    expect(messageSummariesOf(events)).toEqual(
      new Map(messageIds.map((id, index) => [id, `Résumé de m${index + 1}.`])),
    );
    expect(suite.claude.requests).toHaveLength(2);
  });
});

describe('the summaries of a followed conversation a reply came to', () => {
  it('are made again for the conversation and the new message only, without asking', async () => {
    const threadId = await insertThread(3);
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2', 'm3']);
    await summarize(threadId);
    const replyId = await insertTestMessage(suite.database, threadId, {
      sentAt: new Date(LAST_MESSAGE_AT.getTime() + 60_000),
    });
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m4']);

    const events = await open(threadId);

    expect(events[0]).toEqual(expect.objectContaining({ type: 'messages' }));
    expect(messageSummariesOf(events).get(replyId)).toBe('Résumé de m4.');
    expect(messageSummariesOf(events).size).toBe(4);
    expect(suite.claude.conversation.requests).toHaveLength(2);
    expect(suite.claude.messages.requests).toHaveLength(2);
    const prompt = promptTextOf(suite.claude.messages.requests[1]);
    expect(prompt).toContain('Summarize the messages m4.');
    expect(prompt).toMatch(/<contexte>\n<message ref="m3"/);
    const kept = await keptSummaries(
      suite.database,
      await storedMessageIds(suite.database, threadId),
    );
    expect(kept.filter((summary) => summary.kind === 'conversation')).toEqual([
      expect.objectContaining({ messageId: replyId }),
    ]);
  });
});

describe('the summaries kept of a conversation', () => {
  it('are made again by a new version of a prompt without asking, and replace the old ones', async () => {
    const threadId = await insertThread(2);
    const messageIds = await storedMessageIds(suite.database, threadId);
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2']);
    await summarize(threadId);
    // As if the prompts had changed since: what was kept was made by their previous version.
    await suite.database
      .update(aiSummary)
      .set({ promptVersion: sql`${aiSummary.promptVersion} - 1` })
      .where(inArray(aiSummary.messageId, messageIds));
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2']);

    await open(threadId);

    expect(suite.claude.requests).toHaveLength(4);
    const kept = await keptSummaries(suite.database, messageIds);
    expect(kept).toHaveLength(3);
    for (const summary of kept) {
      expect(summary.promptVersion).toBe(PROMPTS[summary.kind].version);
    }
  });

  it('go with the message they summarize', async () => {
    const threadId = await insertThread(2);
    const [firstId = '', lastId = ''] = await storedMessageIds(suite.database, threadId);
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2']);
    await summarize(threadId);

    await suite.database.delete(message).where(eq(message.id, lastId));

    expect(await keptSummaries(suite.database, [lastId])).toEqual([]);
    expect(await keptSummaries(suite.database, [firstId])).toEqual([
      expect.objectContaining({ kind: 'message' }),
    ]);
  });
});
