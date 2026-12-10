import { type Database, mailbox, notifyMailboxChange } from '@mailbox/db';
import { AppError } from '@mailbox/shared';
import { eq, sql } from 'drizzle-orm';

type FailureReason = NonNullable<(typeof mailbox.$inferSelect)['syncFailureReason']>;

/**
 * What a run that read its mailbox at the provider without failing, but left part of it to read
 * to the next, writes on the mailbox: reading goes on, and the mailbox is not in line yet.
 */
export function syncWentOn() {
  return { syncFailingSince: null, syncFailureReason: null };
}

/**
 * What a run that read its mailbox at the provider without failing writes on the mailbox, when it
 * is the run that tells how the reading goes: the copy while there is one, then reading changes.
 */
export function syncSucceeded() {
  return { lastSyncedAt: new Date(), ...syncWentOn() };
}

function failureReasonOf(error: unknown): FailureReason {
  if (error instanceof AppError && error.code === 'MAIL_PROVIDER_UNAVAILABLE') {
    return 'provider_unavailable';
  }
  if (error instanceof AppError && error.code === 'MAIL_PROVIDER_NOT_CONFIGURED') {
    return 'provider_not_configured';
  }
  return 'unexpected';
}

/**
 * Records that a run of a mailbox failed, and why: the time of the first failure since the last
 * success is kept, so that the app can tell how long the mailbox has not been read.
 */
export async function recordSyncFailure(
  database: Database,
  mailboxId: string,
  error: unknown,
): Promise<void> {
  await database
    .update(mailbox)
    .set({
      syncFailingSince: sql`coalesce(${mailbox.syncFailingSince}, now())`,
      syncFailureReason: failureReasonOf(error),
    })
    .where(eq(mailbox.id, mailboxId));
  await notifyMailboxChange(database, mailboxId);
}
