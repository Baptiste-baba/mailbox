import { type Database, messageRefresh } from '@mailbox/db';
import { and, desc, eq } from 'drizzle-orm';
import type { MailboxAccess } from './open-mailbox-access.ts';
import { refreshMessage } from './refresh-message.ts';
import { storeFolders } from './store-folders.ts';
import type { SyncContext } from './sync-context.ts';

/**
 * How long a run reads changed mails; the queue gives its job twice that, which it then ends well
 * within. The next run, a minute later, goes on.
 */
export const READING_TIME_MS = 5 * 60 * 1000;
/** Mails noted in one statement: one action may change more than a statement takes. */
const NOTED_AT_ONCE = 1000;

/** What a run did of the mails to read again of its mailbox. */
export interface RefreshOutcome {
  readCount: number;
  /** Whether no mail is left to read again: the mailbox is in line with its provider. */
  allRead: boolean;
}

/**
 * Notes mails the provider told changed, to read them again. One noted already keeps its turn:
 * reading it tells its latest state all the same.
 */
export async function noteMessagesToRefresh(
  database: Database,
  mailboxId: string,
  providerMessageIds: string[],
): Promise<void> {
  for (let start = 0; start < providerMessageIds.length; start += NOTED_AT_ONCE) {
    const noted = providerMessageIds
      .slice(start, start + NOTED_AT_ONCE)
      .map((providerMessageId) => ({ mailboxId, providerMessageId }));
    await database.insert(messageRefresh).values(noted).onConflictDoNothing();
  }
}

/** Forgets a mail noted to read again: read since, or gone from the mirror. */
export async function forgetMessageToRefresh(
  database: Database,
  mailboxId: string,
  providerMessageId: string,
): Promise<void> {
  await database
    .delete(messageRefresh)
    .where(
      and(
        eq(messageRefresh.mailboxId, mailboxId),
        eq(messageRefresh.providerMessageId, providerMessageId),
      ),
    );
}

/** Forgets every mail of a mailbox noted to read again: the copy started over reads them all. */
export async function forgetMessagesToRefresh(
  database: Database,
  mailboxId: string,
): Promise<void> {
  await database.delete(messageRefresh).where(eq(messageRefresh.mailboxId, mailboxId));
}

/** The next mail of a mailbox to read again: the latest told changed, such as a mail just come. */
async function nextToRefresh(database: Database, mailboxId: string): Promise<string | undefined> {
  const [next] = await database
    .select({ providerMessageId: messageRefresh.providerMessageId })
    .from(messageRefresh)
    .where(eq(messageRefresh.mailboxId, mailboxId))
    .orderBy(desc(messageRefresh.id))
    .limit(1);
  return next?.providerMessageId;
}

/**
 * Reads again the mails noted for a mailbox, at the pace the provider allows, for a few minutes
 * at most. Each is forgotten once stored: a run that stops or fails leaves the others noted.
 * @param signal Stops the reading between two mails, when the queue ends the job.
 * @throws AppError MAIL_PROVIDER_UNAVAILABLE
 */
export async function refreshNotedMessages(
  context: SyncContext,
  access: MailboxAccess,
  mailboxId: string,
  signal: AbortSignal,
): Promise<RefreshOutcome> {
  const readUntil = Date.now() + READING_TIME_MS;
  let next = await nextToRefresh(context.database, mailboxId);
  if (next !== undefined) {
    // A changed mail may be filed in a folder created since the folders were last stored.
    const folders = await access.provider.listFolders(access.accessToken);
    await storeFolders(context.database, mailboxId, folders);
  }
  let readCount = 0;
  while (next !== undefined && Date.now() < readUntil) {
    await refreshMessage(context, access, { mailboxId, providerMessageId: next }, signal);
    await forgetMessageToRefresh(context.database, mailboxId, next);
    readCount += 1;
    next = await nextToRefresh(context.database, mailboxId);
  }
  return { readCount, allRead: next === undefined };
}
