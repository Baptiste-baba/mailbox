import { PaneCard, PaneMessage, Skeleton } from '@mailbox/ui';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { fr } from '../../i18n/fr.ts';
import { useTouchScreen } from '../../shell/touch-screen.ts';
import { ThreadBackButton } from './thread-back-button.tsx';
import { ThreadToolbar } from './thread-toolbar.tsx';

/** Why the chosen thread cannot be shown, with what to do about it. */
export function ThreadMessage({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <PaneMessage
      message={message}
      action={onRetry === undefined ? undefined : { label: fr.common.retry, onClick: onRetry }}
      top={<ThreadBackButton />}
    />
  );
}

/** The pane before a thread is chosen. */
export function ThreadPlaceholder() {
  const touchScreen = useTouchScreen();
  return <PaneMessage message={touchScreen ? fr.thread.touchPlaceholder : fr.thread.placeholder} />;
}

/** Stands in for the thread when it fails to render, so that the list stays usable. */
export function ThreadCrash({ reset }: ErrorComponentProps) {
  return <ThreadMessage message={fr.thread.crash} onRetry={reset} />;
}

/** The shape of a thread while it loads, under its toolbar: nothing moves once it arrives. */
export function ThreadSkeleton() {
  return (
    <PaneCard>
      <ThreadToolbar />
      <div aria-hidden="true" className="flex flex-col gap-6 px-9 py-7 compact:px-4 compact:py-5">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-6 w-3/5" />
          <div className="flex items-center gap-3.5">
            <Skeleton className="size-9 flex-none rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-1/4" />
              <Skeleton className="h-3 w-1/6" />
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-5/6" />
          <Skeleton className="h-3.5 w-2/3" />
        </div>
      </div>
    </PaneCard>
  );
}
