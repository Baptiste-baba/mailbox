import { type Database, mailbox, message, thread } from '@mailbox/db';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copyMailboxPage } from '../../src/sync/copy-mailbox-page.ts';
import type { SyncContext } from '../../src/sync/sync-context.ts';
import { syncMailboxChanges } from '../../src/sync/sync-mailbox-changes.ts';
import { FakeProvider } from './fake-provider.ts';
import {
  insertTestMailbox,
  neverStopped,
  openTestDatabase,
  resetMailTables,
  storedMailbox,
  testMail,
  testSyncContext,
} from './test-mail.ts';

let database: Database;
let provider: FakeProvider;
let context: SyncContext;
let mailboxId: string;

/** A mailbox of two mails, copied: what happens at the provider from now on is a change. */
beforeEach(async () => {
  database ??= openTestDatabase();
  await resetMailTables(database);
  mailboxId = await insertTestMailbox(database);
  provider = new FakeProvider();
  provider.mails = [testMail('m2', { unread: true }), testMail('m1')];
  context = testSyncContext(database, provider);
  await copyMailboxPage(context, mailboxId, neverStopped);
  provider.readIds = [];
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await database.$client.end();
});

const syncChanges = () => syncMailboxChanges(context, mailboxId, neverStopped);

async function storedMail(providerMessageId: string) {
  const [stored] = await database
    .select()
    .from(message)
    .where(eq(message.providerMessageId, providerMessageId));
  return stored;
}

describe('reading what changed in a mailbox', () => {
  it('stores a mail that arrived', async () => {
    provider.receive(testMail('m3', { unread: true }));

    await syncChanges();

    expect(await storedMail('m3')).toMatchObject({ unread: true, inInbox: true });
    expect(provider.readIds).toEqual(['m3']);
  });

  it('follows a mail read, then archived, at the provider', async () => {
    provider.receive(testMail('m2', { unread: false, inInbox: false }));

    await syncChanges();

    expect(await storedMail('m2')).toMatchObject({ unread: false, inInbox: false });
    const [summary] = await database.select().from(thread).where(eq(thread.subject, 'Sujet m2'));
    expect(summary).toMatchObject({ unread: false, inInbox: false });
  });

  it('removes a mail deleted or marked as spam at the provider, without reading it', async () => {
    provider.discard('m1');

    await syncChanges();

    expect(await storedMail('m1')).toBeUndefined();
    expect(await database.select().from(thread)).toHaveLength(1);
    expect(provider.readIds).toEqual([]);
  });

  it('reads nothing when nothing changed, and only what changed since the last time', async () => {
    await syncChanges();
    expect(provider.readIds).toEqual([]);

    provider.receive(testMail('m3'));
    await syncChanges();
    provider.receive(testMail('m4'));
    await syncChanges();

    expect(provider.readIds).toEqual(['m3', 'm4']);
  });
});

describe('reading what changed, when it does not go through', () => {
  it('reads again, after a run that failed, the mails it did not store', async () => {
    provider.receive(testMail('m3'));
    provider.receive(testMail('m4'));
    provider.receive(testMail('m5'));
    provider.unreachableIds.add('m4');
    await expect(syncChanges()).rejects.toMatchObject({ code: 'MAIL_PROVIDER_UNAVAILABLE' });

    provider.unreachableIds.clear();
    await syncChanges();

    expect(await storedMail('m4')).toBeDefined();
    expect(provider.readIds).toEqual(['m5', 'm4', 'm4', 'm3']);
  });

  it('starts the copy of the mailbox over when the provider no longer keeps what changed', async () => {
    const copiedAt = (await storedMailbox(database, mailboxId))?.initialSyncStartedAt;
    provider.oldestCursorKept = 5;

    await syncChanges();

    const stored = await storedMailbox(database, mailboxId);
    expect(stored).toMatchObject({
      syncCursor: null,
      initialSyncPageToken: null,
      initialSyncCompletedAt: null,
    });
    expect(stored?.initialSyncStartedAt.getTime()).toBeGreaterThan(copiedAt?.getTime() ?? 0);
  });
});

describe('reading what changed, in a mailbox that cannot be read yet', () => {
  it('marks as to reconnect a mailbox whose provider withdrew the access', async () => {
    context.accesses.clear();
    provider.accessWithdrawn = true;

    await syncChanges();

    expect((await storedMailbox(database, mailboxId))?.status).toBe('reconnect_required');
  });

  it('waits for the copy to start before reading changes', async () => {
    await database.update(mailbox).set({ syncCursor: null });
    provider.receive(testMail('m3'));

    await syncChanges();

    expect(provider.readIds).toEqual([]);
  });
});

/**
 * One action changes five mails. Each takes two minutes to read: a run reads three before its
 * time is up.
 */
function changeManyMails(): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  provider.beforeRead = async () => {
    vi.setSystemTime(Date.now() + 2 * 60_000);
  };
  for (const id of ['m3', 'm4', 'm5', 'm6', 'm7']) {
    provider.receive(testMail(id));
  }
}

describe('reading what changed, when one action changed many mails', () => {
  beforeEach(changeManyMails);

  // Regression: a run remembered where the reading stood once every changed mail was read. Past
  // the time the queue gives a job, it was given up, then done again from the start, for ever.
  it('reads them over several runs, each once', async () => {
    await syncChanges();
    expect(provider.readIds).toEqual(['m7', 'm6', 'm5']);

    await syncChanges();

    expect(provider.readIds).toEqual(['m7', 'm6', 'm5', 'm4', 'm3']);
    expect(await database.select().from(message)).toHaveLength(7);
  });

  it('reads first a mail that arrived meanwhile', async () => {
    await syncChanges();
    provider.readIds = [];
    provider.receive(testMail('m8'));

    await syncChanges();

    expect(provider.readIds).toEqual(['m8', 'm4', 'm3']);
  });
});

describe('reading what changed, when one action changed many mails over pages', () => {
  beforeEach(changeManyMails);

  // Regression: a run took in one page of what changed, then read it: a mail that arrived after an
  // action told over several pages waited for a run per page.
  it('reads first a mail that arrived after it, however many pages tell the action', async () => {
    provider.changesPerPage = 2;
    provider.receive(testMail('m8'));

    await syncChanges();

    expect(provider.readIds).toEqual(['m8', 'm7', 'm6']);
  });

  it('leaves to the next run the pages it has no time for', async () => {
    // Each change takes two minutes to tell: a run takes in three before its time is up.
    provider.changesPerPage = 1;
    provider.beforeChanges = () => vi.setSystemTime(Date.now() + 2 * 60_000);
    const cursor = async () => (await storedMailbox(database, mailboxId))?.syncCursor;

    await syncChanges();
    expect(await cursor()).toBe('3');

    await syncChanges();
    expect(await cursor()).toBe('5');
  });
});

describe('the time a mailbox was checked, when one action changed many mails', () => {
  beforeEach(changeManyMails);

  it('moves once every changed mail is read', async () => {
    const checkedAt = new Date('2026-11-20T09:00:00.000Z');
    await database.update(mailbox).set({ lastSyncedAt: checkedAt });

    await syncChanges();
    expect((await storedMailbox(database, mailboxId))?.lastSyncedAt).toEqual(checkedAt);

    await syncChanges();
    const lastSyncedAt = (await storedMailbox(database, mailboxId))?.lastSyncedAt;
    expect(lastSyncedAt?.getTime()).toBeGreaterThan(checkedAt.getTime());
  });
});

describe('the access to a mailbox, from one run to the next', () => {
  it('is asked of the provider once, and used while it holds', async () => {
    provider.receive(testMail('m3'));
    await syncChanges();
    await syncChanges();

    expect(provider.renewals).toBe(1);
  });

  it('is asked again once the user signed in again', async () => {
    await insertTestMailbox(database, { address: 'other@example.com' });
    const [other] = await database
      .select()
      .from(mailbox)
      .where(eq(mailbox.address, 'other@example.com'));
    await database
      .update(mailbox)
      .set({ refreshTokenEncrypted: other?.refreshTokenEncrypted ?? '' })
      .where(eq(mailbox.id, mailboxId));

    await syncChanges();

    expect(provider.renewals).toBe(2);
  });
});

describe('reading what changed, after runs that failed', () => {
  it('tells the mailbox read again, and forgets the failure', async () => {
    await database.update(mailbox).set({
      lastSyncedAt: new Date('2026-11-20T09:00:00.000Z'),
      syncFailingSince: new Date('2026-11-20T09:01:00.000Z'),
      syncFailureReason: 'provider_unavailable',
    });

    await syncChanges();

    const stored = await storedMailbox(database, mailboxId);
    expect(stored).toMatchObject({ syncFailingSince: null, syncFailureReason: null });
    expect(stored?.lastSyncedAt?.getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  // Regression: a copy failing on every page was told as going on, never as interrupted: reading
  // the changes, which went through a minute apart, forgot the failure of the copy each time.
  it('keeps the failure of a copy that does not go through', async () => {
    const failingSince = new Date('2026-11-20T09:01:00.000Z');
    await database.update(mailbox).set({
      initialSyncCompletedAt: null,
      syncFailingSince: failingSince,
      syncFailureReason: 'provider_unavailable',
    });
    provider.receive(testMail('m3'));

    await syncChanges();

    expect(await storedMailbox(database, mailboxId)).toMatchObject({
      syncFailingSince: failingSince,
      syncFailureReason: 'provider_unavailable',
    });
    expect(await storedMail('m3')).toBeDefined();
  });
});
