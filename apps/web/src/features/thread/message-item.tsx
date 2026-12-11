import type { Message } from '@mailbox/shared';
import { fr } from '../../i18n/fr.ts';
import { MessageBody } from './message-body.tsx';
import { FoldedMessageHeading, MessageHeading } from './message-heading.tsx';
import { SummaryBox } from './summaries/summary-box.tsx';
import type { ThreadSummaries } from './summaries/use-thread-summaries.ts';

interface MessageItemProps {
  message: Message;
  ownAddress: string | undefined;
  open: boolean;
  onToggle: () => void;
  now: Date;
  /** The summaries of the thread, when the AI is set up. */
  summaries: ThreadSummaries | undefined;
}

/**
 * One message of a conversation: folded to a line with its summary or its start, or open on its
 * whole body, under its summary.
 */
export function MessageItem({
  message,
  ownAddress,
  open,
  onToggle,
  now,
  summaries,
}: MessageItemProps) {
  const summary = summaries?.messages.get(message.id);
  return (
    <div className={open ? 'flex flex-col gap-2 pb-6' : undefined}>
      {/* Both states keep the same button, which would otherwise take the keyboard focus away with it. */}
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full py-4 text-left"
      >
        {open ? (
          <MessageHeading message={message} ownAddress={ownAddress} now={now} />
        ) : (
          <FoldedMessageHeading
            message={message}
            ownAddress={ownAddress}
            now={now}
            summary={summary}
          />
        )}
      </button>
      {open && (
        // The summary keeps as far from the body as from the heading, whose button has its padding.
        <div className="flex flex-col gap-4">
          {summaries !== undefined && summary !== undefined && (
            <SummaryBox
              title={fr.summaries.messageTitle}
              size="sm"
              summary={summary}
              onRetry={summaries.retry}
            />
          )}
          <MessageBody message={message} />
        </div>
      )}
    </div>
  );
}
