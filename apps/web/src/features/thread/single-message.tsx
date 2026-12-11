import type { MailboxSummary, Message, Thread } from '@mailbox/shared';
import { fr } from '../../i18n/fr.ts';
import { MailboxName } from './mailbox-name.tsx';
import { MessageBody } from './message-body.tsx';
import { MessageHeading } from './message-heading.tsx';
import { SummaryBox } from './summaries/summary-box.tsx';
import type { ThreadSummaries } from './summaries/use-thread-summaries.ts';
import { ThreadHeader } from './thread-header.tsx';

interface SingleMessageProps {
  thread: Thread;
  /** The only message of the thread. */
  message: Message;
  mailbox: MailboxSummary | undefined;
  /** The summaries of the thread, while they show. */
  summaries: ThreadSummaries | undefined;
}

/**
 * A thread of one message: its sender stands under the subject, then its summary, then its body
 * takes the width.
 */
export function SingleMessage({ thread, message, mailbox, summaries }: SingleMessageProps) {
  return (
    <>
      <ThreadHeader subject={thread.subject}>
        <MessageHeading message={message} ownAddress={mailbox?.address} now={new Date()}>
          {mailbox !== undefined && <MailboxName mailbox={mailbox} />}
        </MessageHeading>
      </ThreadHeader>
      {summaries !== undefined && (
        <SummaryBox
          title={fr.summaries.mailTitle}
          size="md"
          summary={summaries.conversation}
          onRetry={summaries.retry}
          onShown={summaries.onShown}
        />
      )}
      <MessageBody message={message} />
    </>
  );
}
