import { CONVERSATION_SUMMARY } from '@mailbox/ai';
import { aiSummary, message } from '@mailbox/db';
import { SUMMARIES_HEARTBEAT_MS, summaryEventSchema } from '@mailbox/shared';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { readEventsOf } from './event-stream.ts';
import {
  keptSummariesOfThread,
  messageSummariesOf,
  openSummaries,
  readSummaries,
  scriptConversation,
  scriptMessages,
} from './summaries-requests.ts';
import { useSummariesSuite } from './summaries-suite.ts';
import { insertTestMessage, insertTestThread, storedMessageIds } from './test-mail.ts';

const suite = useSummariesSuite();

function insertThread(messageCount: number): Promise<string> {
  return insertTestThread(suite.database, suite.mailboxId, {
    lastMessageAt: new Date(),
    messageCount,
  });
}

/** Reads a stream until the api tells a heartbeat. */
async function untilHeartbeat(response: Response): Promise<void> {
  if (response.body === null) {
    throw new Error('The stream has no body');
  }
  let told = '';
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    told += chunk;
    if (told.includes('data: {"type":"heartbeat"}')) {
      return;
    }
  }
  throw new Error('The stream ended without a heartbeat');
}

function keptOf(threadId: string) {
  return keptSummariesOfThread(suite.database, threadId);
}

/**
 * As if the thread was summarized before the prompts last changed: it is followed, and all its
 * summaries are to make again once it has been shown for the delay.
 */
async function followThread(threadId: string): Promise<void> {
  const [lastId = ''] = (await storedMessageIds(suite.database, threadId)).slice(-1);
  await suite.database.insert(aiSummary).values({
    kind: 'conversation',
    messageId: lastId,
    model: CONVERSATION_SUMMARY.model,
    promptVersion: CONVERSATION_SUMMARY.version - 1,
    outcome: 'refused',
  });
}

describe('the summaries of a thread Claude keeps silent', () => {
  it(
    'carry a heartbeat meanwhile, for the reader to know the connection lives',
    async () => {
      const threadId = await insertThread(1);
      const answer = suite.claude.conversation.hold();
      scriptConversation(suite.claude);
      const response = await openSummaries(suite.api, suite.cookie, threadId, { ask: true });

      await untilHeartbeat(response);

      answer();
    },
    SUMMARIES_HEARTBEAT_MS + 5000,
  );
});

describe('the summaries of a thread when Claude fails', () => {
  it('tell that the credit is exhausted, and keep nothing to try again later', async () => {
    const threadId = await insertThread(2);
    suite.claude.conversation.fail(402, 'billing_error');
    suite.claude.messages.fail(402, 'billing_error');

    const events = await readSummaries(suite.api, suite.cookie, threadId, { ask: true });

    expect(events).toHaveLength(2);
    expect(events).toEqual(
      expect.arrayContaining([
        { type: 'failed', part: 'conversation', code: 'AI_CREDIT_EXHAUSTED' },
        { type: 'failed', part: 'messages', code: 'AI_CREDIT_EXHAUSTED' },
      ]),
    );
    expect(await keptOf(threadId)).toEqual([]);
  });

  it('tell that Claude is unavailable when its stream breaks off, and keep nothing', async () => {
    const threadId = await insertThread(1);
    suite.claude.conversation.reply(['<resume>Camille '], 'overload');

    expect(await readSummaries(suite.api, suite.cookie, threadId, { ask: true })).toEqual([
      { type: 'conversation', summary: 'Camille', expectedOfYou: null, complete: false },
      { type: 'failed', part: 'conversation', code: 'AI_UNAVAILABLE' },
    ]);
    expect(await keptOf(threadId)).toEqual([]);
  });
});

describe('the summaries of a thread whose message is removed meanwhile', () => {
  it('keep nothing for that message, and tell the others without an error', async () => {
    const threadId = await insertThread(2);
    const [firstId = '', lastId = ''] = await storedMessageIds(suite.database, threadId);
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1']);
    await followThread(threadId);
    const response = await openSummaries(suite.api, suite.cookie, threadId, { ask: false });

    // As a synchronisation would during the delay: the api read the thread with its last message.
    await suite.database.delete(message).where(eq(message.id, lastId));

    const events = await readEventsOf(response, summaryEventSchema);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'conversation', complete: true }),
    );
    expect(messageSummariesOf(events)).toEqual(new Map([[firstId, 'Résumé de m1.']]));
    expect(await keptOf(threadId)).toEqual([
      expect.objectContaining({ kind: 'message', messageId: firstId }),
    ]);
  });
});

describe('the summaries of a thread a reply came to meanwhile', () => {
  it('leave the summary of the conversation made since, up to the reply', async () => {
    const threadId = await insertThread(1);
    const [firstId = ''] = await storedMessageIds(suite.database, threadId);
    scriptConversation(suite.claude);
    await followThread(threadId);
    const response = await openSummaries(suite.api, suite.cookie, threadId, { ask: false });

    // During the delay of this opening, a synchronisation stores a reply, and another device
    // summarizes the conversation up to it: this opening read the thread before, and keeps last.
    const replyId = await insertTestMessage(suite.database, threadId, {
      sentAt: new Date(Date.now() + 60_000),
    });
    await suite.database.insert(aiSummary).values({
      kind: 'conversation',
      messageId: replyId,
      model: CONVERSATION_SUMMARY.model,
      promptVersion: CONVERSATION_SUMMARY.version,
      outcome: 'summarized',
      summary: 'Camille envoie le devis, puis répond.',
    });

    await readEventsOf(response, summaryEventSchema);
    expect(await keptOf(threadId)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'conversation', messageId: firstId }),
        expect.objectContaining({ kind: 'conversation', messageId: replyId }),
      ]),
    );
  });
});
