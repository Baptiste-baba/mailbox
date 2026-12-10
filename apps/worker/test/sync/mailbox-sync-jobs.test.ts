import { setTimeout as wait } from 'node:timers/promises';
import { type Database, mailbox, message } from '@mailbox/db';
import { eq, sql } from 'drizzle-orm';
import type { PgBoss } from 'pg-boss';
import { pino } from 'pino';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createWorkerLogger } from '../../src/create-worker-logger.ts';
import { createJobQueue } from '../../src/job-queue.ts';
import { registerMailboxSyncJobs } from '../../src/sync/mailbox-sync-jobs.ts';
import { ReadPace } from '../../src/sync/read-pace.ts';
import { FakeProvider } from './fake-provider.ts';
import {
  insertTestMailbox,
  openTestDatabase,
  resetMailTables,
  storedMailbox,
  testMail,
  testSyncContext,
} from './test-mail.ts';

const COPY_WAIT_MS = 30_000;
const logger = pino({ level: 'silent' });

async function waitForCopy(database: Database, mailboxId: string): Promise<void> {
  const deadline = Date.now() + COPY_WAIT_MS;
  while (Date.now() < deadline) {
    const [stored] = await database.select().from(mailbox).where(eq(mailbox.id, mailboxId));
    if (stored?.initialSyncCompletedAt != null) {
      return;
    }
    await wait(250);
  }
  throw new Error(`Mailbox not copied within ${COPY_WAIT_MS} ms`);
}

let database: Database;
let jobQueue: PgBoss;

beforeEach(async () => {
  database = openTestDatabase();
  await resetMailTables(database);
  jobQueue = createJobQueue(process.env.DATABASE_URL ?? '', logger);
  await jobQueue.start();
});

afterEach(async () => {
  await jobQueue.stop({ graceful: false });
  await database.$client.end();
});

describe('the copy of the mailboxes, in the background', { timeout: 40_000 }, () => {
  it('copies a connected mailbox down to its oldest mail, a page calling for the next', async () => {
    const provider = new FakeProvider();
    provider.mails = ['m5', 'm4', 'm3', 'm2', 'm1'].map((id) => testMail(id));
    const mailboxId = await insertTestMailbox(database);

    await registerMailboxSyncJobs(jobQueue, testSyncContext(database, provider));
    await waitForCopy(database, mailboxId);

    const stored = await database.select({ id: message.providerMessageId }).from(message);
    expect(stored.map((row) => row.id).sort()).toEqual(['m1', 'm2', 'm3', 'm4', 'm5']);
    expect(provider.pagesAsked).toEqual([null, '2', '4']);
  });
});

describe('the changes of the mailboxes, in the background', { timeout: 40_000 }, () => {
  it('stores what changed in a mailbox copied already', async () => {
    const provider = new FakeProvider();
    provider.mails = [testMail('m1')];
    const mailboxId = await insertTestMailbox(database);
    const context = testSyncContext(database, provider);
    await registerMailboxSyncJobs(jobQueue, context);
    await waitForCopy(database, mailboxId);
    await jobQueue.stop({ graceful: true });

    provider.receive(testMail('m2'));
    jobQueue = createJobQueue(process.env.DATABASE_URL ?? '', logger);
    await jobQueue.start();
    await registerMailboxSyncJobs(jobQueue, context);

    await expect
      .poll(async () => (await database.select().from(message)).length, { timeout: COPY_WAIT_MS })
      .toBe(2);
  });
});

describe('a mailbox job that fails, in the background', { timeout: 40_000 }, () => {
  it('records that the mailbox could not be read, and why', async () => {
    const provider = new FakeProvider();
    provider.mails = [testMail('m1')];
    provider.unreachableIds.add('m1');
    const mailboxId = await insertTestMailbox(database);

    await registerMailboxSyncJobs(jobQueue, testSyncContext(database, provider));

    await expect
      .poll(async () => (await storedMailbox(database, mailboxId))?.syncFailureReason, {
        timeout: COPY_WAIT_MS,
      })
      .toBe('provider_unavailable');
  });

  it('logs and keeps its error without the mail it was storing', async () => {
    const subject = 'Sujet qui doit rester hors des journaux';
    const provider = new FakeProvider();
    provider.mails = [testMail('m1', { subject })];
    await insertTestMailbox(database);
    // The mailbox is removed while its copy reads a mail: storing that mail fails.
    provider.beforeRead = () => resetMailTables(database);
    const lines: string[] = [];
    const logger = createWorkerLogger('error', { write: (line) => void lines.push(line) });

    await registerMailboxSyncJobs(jobQueue, { ...testSyncContext(database, provider), logger });

    await expect.poll(() => lines.length, { timeout: COPY_WAIT_MS }).toBe(1);
    expect(lines[0]).toContain('Failed query: insert into');
    expect(lines[0]).not.toContain(subject);
    // The test database keeps the jobs of earlier runs: only the one that just failed counts.
    const { jobId } = JSON.parse(lines[0] ?? '{}');
    const failedJobOutput = async () => {
      const { rows } = await database.execute<{ output: string | null }>(
        sql`select output::text as output from pgboss.job where id = ${jobId}`,
      );
      return rows[0]?.output ?? '';
    };
    await expect.poll(failedJobOutput, { timeout: COPY_WAIT_MS }).toContain('insert into');
    expect(await failedJobOutput()).not.toContain(subject);
  });
});

describe('a mailbox job the worker stops', { timeout: 40_000 }, () => {
  // Regression: every restart of the worker was told as a failure to read the mailbox.
  it('tells no failure of the mailbox', async () => {
    const provider = new FakeProvider();
    provider.mails = ['m2', 'm1'].map((id) => testMail(id));
    const mailboxId = await insertTestMailbox(database);
    const lines: string[] = [];
    const logger = createWorkerLogger('info', { write: (line) => void lines.push(line) });
    const stopping = new AbortController();
    // One read a minute: the copy waits for its second mail when the worker stops.
    const context = {
      ...testSyncContext(database, provider),
      logger,
      pace: new ReadPace(60_000),
      stopping: stopping.signal,
    };
    await registerMailboxSyncJobs(jobQueue, context);
    await expect
      .poll(async () => (await database.select().from(message)).length, { timeout: COPY_WAIT_MS })
      .toBe(1);

    stopping.abort();
    await jobQueue.stop({ graceful: true, timeout: 500 });

    const jobLine = () => lines.find((line) => line.includes('Mailbox job'));
    await expect.poll(jobLine, { timeout: COPY_WAIT_MS }).toContain('Mailbox job stopped');
    expect((await storedMailbox(database, mailboxId))?.syncFailingSince).toBeNull();
  });
});

describe('a mailbox job the queue gives up on, past its time', { timeout: 40_000 }, () => {
  // Regression: told as a stop of the worker, a job that never ended in time went unseen.
  it('tells the failure of the mailbox', async () => {
    const provider = new FakeProvider();
    provider.mails = ['m2', 'm1'].map((id) => testMail(id));
    // Waiting for its user to sign in again, the mailbox gets no job as the worker starts: its
    // copy is the job sent below, given a second.
    const mailboxId = await insertTestMailbox(database, { status: 'reconnect_required' });
    const lines: string[] = [];
    const logger = createWorkerLogger('info', { write: (line) => void lines.push(line) });
    // One read a minute: the copy waits for its second mail past the second its job is given.
    const context = { ...testSyncContext(database, provider), logger, pace: new ReadPace(60_000) };
    await registerMailboxSyncJobs(jobQueue, context);
    await database.update(mailbox).set({ status: 'connected' });

    // The queue of the copy, named as the worker names it.
    await jobQueue.send('mailbox-copy', { mailboxId }, { expireInSeconds: 1 });

    const failingSince = async () => (await storedMailbox(database, mailboxId))?.syncFailingSince;
    await expect.poll(failingSince, { timeout: COPY_WAIT_MS }).toBeInstanceOf(Date);
    expect(lines.find((line) => line.includes('Mailbox job'))).toContain('Mailbox job failed');
  });
});
