import type { MailboxSummary, MailboxSync } from '@mailbox/shared';
import { ProgressBar } from '@mailbox/ui';
import { formatDayPhrase } from '../../dates/format-day-phrase.ts';
import { formatElapsed } from '../../dates/format-elapsed.ts';
import { formatTime } from '../../dates/format-mail-date.ts';
import { fr } from '../../i18n/fr.ts';
import { LOCALE } from '../../locale.ts';

const counts = new Intl.NumberFormat(LOCALE);

type Copying = Extract<MailboxSync, { state: 'copying' }>;
type Interrupted = Extract<MailboxSync, { state: 'interrupted' }>;

/** "À jour · vérifiée à 14:32" today, "À jour · vérifiée hier à 18:42" before. */
function upToDateText(checkedAt: string | null, now: Date): string {
  if (checkedAt === null) {
    return fr.mailboxes.upToDate;
  }
  const time = formatTime(new Date(checkedAt));
  const day = formatDayPhrase(checkedAt, now);
  const checked =
    day === fr.dates.today ? fr.mailboxes.checkedToday(time) : fr.mailboxes.checkedOn(day, time);
  return fr.mailboxes.statusWithDetail(fr.mailboxes.upToDate, checked);
}

function interruptionText({ reason, since }: Interrupted, now: Date): string {
  switch (reason) {
    case 'providerUnavailable':
      return fr.mailboxes.interruptions.providerUnavailable(formatElapsed(since, now));
    case 'providerNotConfigured':
      return fr.mailboxes.interruptions.providerNotConfigured;
    case 'unexpected':
      return fr.mailboxes.interruptions.unexpected(formatElapsed(since, now));
  }
}

/**
 * Under the address of a mailbox, in the settings: how the reading of its mail goes, or what keeps
 * it from being read and why.
 */
export function MailboxStatus({ mailbox, now }: { mailbox: MailboxSummary; now: Date }) {
  if (mailbox.status === 'reconnectRequired') {
    return (
      <Problem
        text={fr.mailboxes.statusWithDetail(
          fr.mailboxes.reconnectRequired,
          fr.mailboxes.reconnectReason,
        )}
      />
    );
  }
  const { sync } = mailbox;
  switch (sync.state) {
    case 'upToDate':
      return (
        <span className="pt-0.5 text-small text-ink-2">{upToDateText(sync.checkedAt, now)}</span>
      );
    case 'copying':
      return <CopyProgress sync={sync} />;
    case 'interrupted':
      return (
        <Problem
          text={fr.mailboxes.statusWithDetail(
            fr.common.syncInterrupted,
            interruptionText(sync, now),
          )}
        />
      );
  }
}

function Problem({ text }: { text: string }) {
  return <span className="pt-0.5 text-small text-warn">{text}</span>;
}

/** How many mails are copied, in words and on a bar once the provider told how many there are. */
function CopyProgress({ sync }: { sync: Copying }) {
  return (
    <div className="flex flex-col gap-2 pt-0.5">
      <span className="text-small text-ink-2">
        {sync.totalCount === null
          ? fr.mailboxes.copying
          : fr.mailboxes.statusWithDetail(
              fr.mailboxes.copying,
              fr.mailboxes.copiedCount(
                counts.format(sync.copiedCount),
                counts.format(sync.totalCount),
              ),
            )}
      </span>
      {sync.totalCount !== null && sync.totalCount > 0 && (
        <ProgressBar
          label={fr.mailboxes.copyProgress}
          value={sync.copiedCount}
          max={sync.totalCount}
        />
      )}
    </div>
  );
}
