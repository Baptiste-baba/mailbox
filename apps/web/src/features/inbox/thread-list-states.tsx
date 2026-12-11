import { Skeleton, StateMessage } from '@mailbox/ui';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { fr } from '../../i18n/fr.ts';
import { MenuButton } from '../../shell/menu-button.tsx';

const SKELETON_ROW_IDS = Array.from({ length: 8 }, (_, index) => `skeleton-row-${index}`);

/** Cards in the shape of threads while the first page loads. */
export function ThreadListSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2 px-4 pt-1 compact:px-2">
      {SKELETON_ROW_IDS.map((rowId) => (
        <div key={rowId} className="flex gap-3 rounded-xl border border-line px-3.5 py-3">
          <Skeleton className="size-10 self-center rounded-full" />
          <div className="flex flex-1 flex-col gap-2.5 pt-1">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3.5 w-4/5" />
            <Skeleton className="h-3 w-3/5" />
            <Skeleton className="mt-1.5 h-3 w-1/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface ThreadListMessageProps {
  message: string;
  action?: { label: string; onClick: () => void };
}

/** What the list shows instead of threads: why there is none, and what to do about it. */
export function ThreadListMessage({ message, action }: ThreadListMessageProps) {
  return <StateMessage message={message} action={action} className="px-8 pt-16" />;
}

/** The end of a list whose next page failed to load, with the way to ask for it again. */
export function LoadMoreError({ onRetry }: { onRetry: () => void }) {
  return (
    <StateMessage
      message={fr.inbox.loadMoreError}
      action={{ label: fr.common.retry, onClick: onRetry }}
      layout="inline"
      className="justify-center py-3"
    />
  );
}

/**
 * Stands in for the list when it fails to render, so that the rest of the app stays usable. On a
 * phone, ☰ stays where the list has it: the menu is the way to the rest of the app.
 */
export function ThreadListCrash({ reset }: ErrorComponentProps) {
  return (
    <>
      <div className="flex flex-none px-2 pt-screen-2 empty:hidden">
        <MenuButton />
      </div>
      <ThreadListMessage
        message={fr.inbox.crash}
        action={{ label: fr.common.retry, onClick: reset }}
      />
    </>
  );
}
