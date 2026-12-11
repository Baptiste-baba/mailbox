import type { MailboxSummary, Thread } from '@mailbox/shared';
import { useState } from 'react';
import { fr } from '../../i18n/fr.ts';
import { MailboxName } from './mailbox-name.tsx';
import { MessageItem } from './message-item.tsx';
import { participantsLine } from './participants.ts';
import { SummaryBox } from './summaries/summary-box.tsx';
import type { ThreadSummaries } from './summaries/use-thread-summaries.ts';
import { ThreadHeader } from './thread-header.tsx';

interface ConversationProps {
  thread: Thread;
  mailbox: MailboxSummary | undefined;
  /** The summaries of the thread, while they show. */
  summaries: ThreadSummaries | undefined;
}

/**
 * A thread of several messages: who takes part under the subject, the summary of the conversation,
 * then the messages, oldest first.
 */
export function Conversation({ thread, mailbox, summaries }: ConversationProps) {
  return (
    <>
      <ThreadHeader subject={thread.subject}>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-small text-ink-2">
          <span>{participantsLine(thread.messages, mailbox?.address)}</span>
          {mailbox !== undefined && <MailboxName mailbox={mailbox} />}
        </div>
      </ThreadHeader>
      {summaries !== undefined && (
        <SummaryBox
          title={fr.summaries.conversationTitle}
          size="md"
          summary={summaries.conversation}
          onRetry={summaries.retry}
          onShown={summaries.onShown}
        />
      )}
      <MessageList thread={thread} ownAddress={mailbox?.address} summaries={summaries} />
    </>
  );
}

interface MessageListProps {
  thread: Thread;
  ownAddress: string | undefined;
  summaries: ThreadSummaries | undefined;
}

/**
 * The messages, each set apart by a line: only the latest is open at first, and a message that
 * comes while the thread is read opens as the new latest.
 */
function MessageList({ thread, ownAddress, summaries }: MessageListProps) {
  const latestId = thread.messages.at(-1)?.id;
  const [openIds, setOpenIds] = useState(() => new Set([latestId]));
  // Set while rendering, as React advises for state that follows a prop: no folded frame shows.
  const [openedLatestId, setOpenedLatestId] = useState(latestId);
  if (latestId !== openedLatestId) {
    setOpenedLatestId(latestId);
    setOpenIds((previous) => new Set(previous).add(latestId));
  }
  const toggle = (messageId: string) =>
    setOpenIds((previous) => {
      const next = new Set(previous);
      if (!next.delete(messageId)) {
        next.add(messageId);
      }
      return next;
    });
  const now = new Date();
  return (
    <ol aria-label={fr.thread.messagesLabel} className="divide-y divide-line">
      {thread.messages.map((message) => (
        <li key={message.id}>
          <MessageItem
            message={message}
            ownAddress={ownAddress}
            open={openIds.has(message.id)}
            onToggle={() => toggle(message.id)}
            now={now}
            summaries={summaries}
          />
        </li>
      ))}
    </ol>
  );
}
