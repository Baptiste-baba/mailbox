import type { Thread } from '@mailbox/shared';
import { PaneCard } from '@mailbox/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { ApiError } from '../../api/api-error.ts';
import { mailboxesQuery } from '../../api/mailboxes-query.ts';
import { threadQuery } from '../../api/thread-query.ts';
import { fr } from '../../i18n/fr.ts';
import { Conversation } from './conversation.tsx';
import { ReplyBar } from './reply-bar.tsx';
import { SingleMessage } from './single-message.tsx';
import { useThreadSummaries } from './summaries/use-thread-summaries.ts';
import { ThreadMessage, ThreadSkeleton } from './thread-states.tsx';
import { ThreadToolbar } from './thread-toolbar.tsx';

const threadRoute = getRouteApi('/_shell/$view/$id');

function isNotFound(error: Error | null): boolean {
  return error instanceof ApiError && error.code === 'THREAD_NOT_FOUND';
}

/**
 * The open thread, or why it cannot be shown. A thread on screen stays there when a refresh fails,
 * unless the server says it no longer exists.
 */
export function ThreadPane() {
  const { id } = threadRoute.useParams();
  const thread = useQuery(threadQuery(id));
  if (isNotFound(thread.error)) {
    return <ThreadMessage message={fr.thread.notFound} />;
  }
  if (thread.data === undefined) {
    return thread.isError ? (
      <ThreadMessage message={fr.thread.error} onRetry={() => thread.refetch()} />
    ) : (
      <ThreadSkeleton />
    );
  }
  // A new thread starts with its own messages folded, whatever was open in the previous one.
  return <OpenThread key={thread.data.id} thread={thread.data} />;
}

function OpenThread({ thread }: { thread: Thread }) {
  const mailbox = useQuery(mailboxesQuery).data?.mailboxes.find(
    (candidate) => candidate.id === thread.mailboxId,
  );
  const summaries = useThreadSummaries(thread);
  const onlyMessage = thread.messages.length === 1 ? thread.messages[0] : undefined;
  const latestMessage = thread.messages.at(-1);
  return (
    <PaneCard>
      <ThreadToolbar onSummarize={summaries?.ask} />
      {/* Room kept for the scrollbar: a mail fitted to the width would otherwise change size as
        the pane starts or stops scrolling, which could start or stop it again, without end. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-none [scrollbar-gutter:stable]">
        <article className="flex flex-col gap-6 px-9 py-7 compact:gap-5 compact:px-4 compact:py-5">
          {onlyMessage === undefined ? (
            <Conversation thread={thread} mailbox={mailbox} summaries={summaries?.shown} />
          ) : (
            <SingleMessage
              thread={thread}
              message={onlyMessage}
              mailbox={mailbox}
              summaries={summaries?.shown}
            />
          )}
        </article>
      </div>
      {latestMessage !== undefined && (
        <ReplyBar latestMessage={latestMessage} ownAddress={mailbox?.address} />
      )}
    </PaneCard>
  );
}
