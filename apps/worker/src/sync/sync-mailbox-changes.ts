import { mailbox, notifyMailboxChange } from '@mailbox/db';
import type { ProviderChanges } from '@mailbox/shared';
import { and, eq, isNotNull } from 'drizzle-orm';
import {
  forgetMessagesToRefresh,
  forgetMessageToRefresh,
  noteMessagesToRefresh,
  type RefreshOutcome,
  refreshNotedMessages,
} from './messages-to-refresh.ts';
import { type MailboxAccess, openMailboxAccess } from './open-mailbox-access.ts';
import { removeMessage } from './remove-message.ts';
import type { SyncContext } from './sync-context.ts';
import { syncSucceeded, syncWentOn } from './sync-health.ts';

/**
 * Starts the copy of the whole mailbox over: the provider no longer tells what changed since the
 * mailbox was last read, so every mail is read again, and those it no longer has are removed.
 */
async function startCopyOver(context: SyncContext, mailboxId: string): Promise<void> {
  await context.database
    .update(mailbox)
    .set({
      syncCursor: null,
      initialSyncStartedAt: new Date(),
      initialSyncPageToken: null,
      initialSyncCompletedAt: null,
    })
    .where(eq(mailbox.id, mailboxId));
  await forgetMessagesToRefresh(context.database, mailboxId);
  await notifyMailboxChange(context.database, mailboxId);
  context.logger.warn({ mailboxId }, 'Changes of the mailbox lost: copying it again');
}

/**
 * Takes in what the provider told changed, then moves on to what it tells next. The mails gone are
 * removed, without asking the provider; those that changed are noted, to read again.
 */
async function takeInChanges(
  context: SyncContext,
  mailboxId: string,
  changes: ProviderChanges,
): Promise<void> {
  for (const providerMessageId of changes.goneMessageIds) {
    await removeMessage(context.database, mailboxId, providerMessageId);
    await forgetMessageToRefresh(context.database, mailboxId, providerMessageId);
  }
  await noteMessagesToRefresh(context.database, mailboxId, changes.changedMessageIds);
  await context.database
    .update(mailbox)
    .set({ syncCursor: changes.nextCursor })
    .where(eq(mailbox.id, mailboxId));
}

/**
 * Remembers how reading the mailbox goes. The mailbox is checked once no changed mail is left to
 * read: until then, it keeps the time it was last. While the mailbox is copied, the copy tells
 * how its reading goes: changes read fine a minute apart would otherwise forget the failure of a
 * copy that does not go through.
 */
async function rememberHowReadingWent(
  context: SyncContext,
  stored: typeof mailbox.$inferSelect,
  { allRead }: RefreshOutcome,
): Promise<void> {
  if (stored.initialSyncCompletedAt === null) {
    return;
  }
  await context.database
    .update(mailbox)
    .set(allRead ? syncSucceeded() : syncWentOn())
    .where(eq(mailbox.id, stored.id));
  // The mails told their own changes; the mailbox tells it is read again after failing.
  if (stored.syncFailingSince !== null) {
    await notifyMailboxChange(context.database, stored.id);
  }
}

/**
 * How long a run takes in changes and reads changed mails; the queue gives its job twice that,
 * which it then ends well within. The next run, a minute later, goes on.
 */
export const RUN_TIME_MS = 5 * 60 * 1000;

/** How many mails a run was told changed, and gone. */
interface TakenIn {
  changed: number;
  gone: number;
}

/**
 * Takes in what changed since the mailbox was last read, page after page, until no change follows
 * or the time given is up: a mail come after an action on many is noted in the same run.
 * @returns Null when the provider no longer keeps what changed since the mailbox was last read.
 */
async function takeInAllChanges(
  context: SyncContext,
  access: MailboxAccess,
  stored: { id: string; syncCursor: string },
  until: number,
  signal: AbortSignal,
): Promise<TakenIn | null> {
  const takenIn = { changed: 0, gone: 0 };
  let cursor = stored.syncCursor;
  let changes: ProviderChanges | null;
  do {
    signal.throwIfAborted();
    changes = await access.provider.listChanges(access.accessToken, cursor);
    if (changes === null) {
      return null;
    }
    await takeInChanges(context, stored.id, changes);
    takenIn.changed += changes.changedMessageIds.length;
    takenIn.gone += changes.goneMessageIds.length;
    cursor = changes.nextCursor;
  } while (changes.moreFollow && Date.now() < until);
  return takenIn;
}

/**
 * Brings a mailbox in line with what changed at its provider since it was last read: new mails,
 * mails read or unread, archived, filed, deleted. All that changed is taken in first, where the
 * reading of changes stands moving on with each page; each changed mail is noted, then read again,
 * the latest first, for a few minutes a run. A run that fails or stops leaves the mails it did not
 * read noted for the next.
 * There is nothing to do for a mailbox removed, waiting for its user to sign in again, or whose
 * copy has not started.
 * @param signal Stops the run between two pages of changes or two mails, when the queue ends the
 * job.
 * @throws AppError MAIL_PROVIDER_UNAVAILABLE
 * @throws AppError MAIL_PROVIDER_NOT_CONFIGURED
 */
export async function syncMailboxChanges(
  context: SyncContext,
  mailboxId: string,
  signal: AbortSignal,
): Promise<void> {
  const startedAt = Date.now();
  const until = startedAt + RUN_TIME_MS;
  const [stored] = await context.database
    .select()
    .from(mailbox)
    .where(
      and(
        eq(mailbox.id, mailboxId),
        eq(mailbox.status, 'connected'),
        isNotNull(mailbox.syncCursor),
      ),
    );
  const access = stored && (await openMailboxAccess(context, stored));
  if (stored?.syncCursor == null || access === undefined) {
    return;
  }
  const readFrom = { id: stored.id, syncCursor: stored.syncCursor };
  const takenIn = await takeInAllChanges(context, access, readFrom, until, signal);
  if (takenIn === null) {
    await startCopyOver(context, mailboxId);
    return;
  }
  const outcome = await refreshNotedMessages(context, access, mailboxId, until, signal);
  await rememberHowReadingWent(context, stored, outcome);
  if (takenIn.changed + takenIn.gone + outcome.readCount > 0) {
    const { readCount: read, allRead } = outcome;
    const durationMs = Date.now() - startedAt;
    context.logger.info(
      { mailboxId, ...takenIn, read, allRead, durationMs },
      'Mailbox changes stored',
    );
  }
}
