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
import { openMailboxAccess } from './open-mailbox-access.ts';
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
 * Brings a mailbox in line with what changed at its provider since it was last read: new mails,
 * mails read or unread, archived, filed, deleted. Where the reading of changes stands moves on at
 * once; each changed mail is noted, then read again, a few minutes of them a run. A run that
 * fails or stops leaves the mails it did not read noted for the next.
 * There is nothing to do for a mailbox removed, waiting for its user to sign in again, or whose
 * copy has not started.
 * @param signal Stops the run between two mails, when the queue ends the job.
 * @throws AppError MAIL_PROVIDER_UNAVAILABLE
 * @throws AppError MAIL_PROVIDER_NOT_CONFIGURED
 */
export async function syncMailboxChanges(
  context: SyncContext,
  mailboxId: string,
  signal: AbortSignal,
): Promise<void> {
  const startedAt = Date.now();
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
  const changes = await access.provider.listChanges(access.accessToken, stored.syncCursor);
  if (changes === null) {
    await startCopyOver(context, mailboxId);
    return;
  }
  await takeInChanges(context, mailboxId, changes);
  const outcome = await refreshNotedMessages(context, access, mailboxId, signal);
  await rememberHowReadingWent(context, stored, outcome);
  const { changedMessageIds: changed, goneMessageIds: gone } = changes;
  if (changed.length + gone.length + outcome.readCount > 0) {
    context.logger.info(
      {
        mailboxId,
        changed: changed.length,
        gone: gone.length,
        read: outcome.readCount,
        allRead: outcome.allRead,
        durationMs: Date.now() - startedAt,
      },
      'Mailbox changes stored',
    );
  }
}
