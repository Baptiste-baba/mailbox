import { MESSAGE_SUMMARIES } from '@mailbox/ai';
import { aiSummary } from '@mailbox/db';
import { threadSchema } from '@mailbox/shared';
import { describe, expect, it } from 'vitest';
import { readSummaries, scriptConversation, scriptMessages } from './summaries-requests.ts';
import { useSummariesSuite } from './summaries-suite.ts';
import { insertTestThread, storedMessageIds } from './test-mail.ts';

const suite = useSummariesSuite();

function insertThread(messageCount: number): Promise<string> {
  return insertTestThread(suite.database, suite.mailboxId, {
    lastMessageAt: new Date('2026-12-01T10:00:00.000Z'),
    messageCount,
  });
}

async function hasSummary(threadId: string): Promise<boolean> {
  const response = await fetch(`${suite.api.url}/api/threads/${threadId}`, {
    headers: { cookie: suite.cookie },
  });
  return threadSchema.parse(await response.json()).hasSummary;
}

function summarize(threadId: string) {
  return readSummaries(suite.api, suite.cookie, threadId, { ask: true });
}

describe('GET /api/threads/:threadId, whether the thread was summarized', () => {
  it('tells a thread never summarized', async () => {
    expect(await hasSummary(await insertThread(2))).toBe(false);
  });

  it('tells a thread once its summaries are kept', async () => {
    const threadId = await insertThread(2);
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2']);

    await summarize(threadId);

    expect(await hasSummary(threadId)).toBe(true);
  });

  it('tells a thread once Claude declined to summarize it', async () => {
    const threadId = await insertThread(1);
    suite.claude.conversation.refuse();

    await summarize(threadId);

    expect(await hasSummary(threadId)).toBe(true);
  });

  it('tells a thread summarized by an older model and version of the prompt', async () => {
    const threadId = await insertThread(2);
    const [firstId = ''] = await storedMessageIds(suite.database, threadId);
    await suite.database.insert(aiSummary).values({
      kind: 'message',
      messageId: firstId,
      model: 'claude-older',
      promptVersion: MESSAGE_SUMMARIES.version - 1,
      outcome: 'summarized',
      summary: 'Camille envoie le devis.',
    });

    expect(await hasSummary(threadId)).toBe(true);
  });
});
