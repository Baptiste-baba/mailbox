import { randomUUID } from 'node:crypto';
import { type Database, message } from '@mailbox/db';
import { errorResponseSchema, summaryEventSchema, threadSummariesPath } from '@mailbox/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readEventsUntilEnd } from './event-stream.ts';
import { type RunningApi, startApi } from './start-api.ts';
import { signInOnFreshInstance } from './test-account.ts';
import { openTestDatabase } from './test-database.ts';
import { insertTestMailbox, insertTestThread, resetMailTables } from './test-mail.ts';

const TIME_ZONE = 'Europe/Paris';

let withoutKey: RunningApi;
let withKey: RunningApi;
let database: Database;
let cookie: string;
let threadId: string;

beforeAll(async () => {
  database = openTestDatabase();
  withoutKey = await startApi();
  // Both instances share the database, so the session of the first one is valid on the second.
  cookie = await signInOnFreshInstance(withoutKey, database);
  withKey = await startApi({ ANTHROPIC_API_KEY: 'test-key' });
  await resetMailTables(database);
  const mailboxId = await insertTestMailbox(database, {
    name: 'Travail',
    address: 'alex@studio.example',
  });
  threadId = await insertTestThread(database, mailboxId, {
    lastMessageAt: new Date('2026-12-01T10:00:00.000Z'),
    messageCount: 3,
  });
});

afterAll(async () => {
  await resetMailTables(database);
  await withoutKey.close();
  await withKey.close();
  await database.$client.end();
});

function summariesUrl(api: RunningApi, id: string, timeZone: string | null = TIME_ZONE) {
  const query = timeZone === null ? '' : `?timeZone=${encodeURIComponent(timeZone)}`;
  return `${api.url}/api${threadSummariesPath(id)}${query}`;
}

async function refusal(url: string, cookie: string) {
  const response = await fetch(url, { headers: { cookie } });
  return { status: response.status, code: errorResponseSchema.parse(await response.json()).code };
}

describe('GET /api/threads/:threadId/summaries, refusals', () => {
  it('is closed to a visitor without a session', async () => {
    const response = await fetch(summariesUrl(withKey, threadId));

    expect(response.status).toBe(401);
  });

  it('answers THREAD_NOT_FOUND for a thread that does not exist', async () => {
    expect(await refusal(summariesUrl(withKey, randomUUID()), cookie)).toEqual({
      status: 404,
      code: 'THREAD_NOT_FOUND',
    });
  });

  it('answers AI_NOT_CONFIGURED when the instance has no Anthropic key', async () => {
    expect(await refusal(summariesUrl(withoutKey, threadId), cookie)).toEqual({
      status: 409,
      code: 'AI_NOT_CONFIGURED',
    });
  });

  it.each([
    ['missing', null],
    ['unknown', 'Mars/Olympus'],
  ])('answers VALIDATION_FAILED for a time zone that is %s', async (_case, timeZone) => {
    expect(await refusal(summariesUrl(withKey, threadId, timeZone), cookie)).toEqual({
      status: 400,
      code: 'VALIDATION_FAILED',
    });
  });
});

describe('GET /api/threads/:threadId/summaries, stream', () => {
  it('tells the conversation until it is complete, then the summary of every message', async () => {
    const events = await readEventsUntilEnd(
      summariesUrl(withKey, threadId),
      cookie,
      summaryEventSchema,
    );

    const conversations = events.filter((event) => event.type === 'conversation');
    expect(conversations.at(-1)?.complete).toBe(true);
    const storedMessages = await database
      .select({ id: message.id })
      .from(message)
      .where(eq(message.threadId, threadId));
    const summarized = events.flatMap((event) =>
      event.type === 'messages' ? event.summaries.map((entry) => entry.messageId) : [],
    );
    expect(summarized.sort()).toEqual(storedMessages.map((stored) => stored.id).sort());
  });
});
