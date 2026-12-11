import { useInfiniteQuery } from '@tanstack/react-query';
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { type ThreadFilters, threadPagesQuery } from '../../api/thread-pages-query.ts';
import { fr } from '../../i18n/fr.ts';
import { EmptyThreadList } from './empty-thread-list.tsx';
import { ThreadListMessage, ThreadListSkeleton } from './thread-list-states.tsx';
import { VirtualThreadList } from './virtual-thread-list.tsx';

interface ThreadListProps {
  filters: ThreadFilters;
  /** A header scrolling away with the threads, above them, as on a phone. */
  header?: ReactNode | undefined;
  /** Told the element that scrolls the threads. */
  onScroller?: ((scroller: HTMLElement | null) => void) | undefined;
}

/**
 * The threads of the current view in their scroll, below the header if any. The header stays the
 * same element whatever the list shows, so that a control in it keeps the focus as it changes the
 * list.
 */
export function ThreadList({ filters, header, onScroller }: ThreadListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const attachScroller = useCallback(
    (scroller: HTMLDivElement | null) => {
      scrollRef.current = scroller;
      onScroller?.(scroller);
    },
    [onScroller],
  );
  const headerHeight = useHeight(headerRef);
  useStartOnFilterChange(scrollRef, filters, headerHeight);
  return (
    <div
      ref={attachScroller}
      // On a phone, room at the end for the last card to scroll clear of "Nouveau", floating over it
      // above the home bar.
      className="min-h-0 flex-1 overflow-y-auto overscroll-none pb-3 [scrollbar-gutter:stable] compact:pb-[calc(--spacing(24)+var(--screen-bottom))]"
    >
      {header !== undefined && <div ref={headerRef}>{header}</div>}
      <ThreadListContent filters={filters} scrollRef={scrollRef} headerHeight={headerHeight} />
    </div>
  );
}

interface ThreadListContentProps {
  filters: ThreadFilters;
  scrollRef: RefObject<HTMLDivElement | null>;
  headerHeight: number;
}

/**
 * The threads, or why there is none to show. Threads already shown stay on screen when a later
 * request fails: only a first load that fails gives way to the error.
 */
function ThreadListContent({ filters, scrollRef, headerHeight }: ThreadListContentProps) {
  const pages = useInfiniteQuery(threadPagesQuery(filters));
  if (pages.data === undefined) {
    return pages.isError ? (
      <ThreadListMessage
        message={fr.inbox.error}
        action={{ label: fr.common.retry, onClick: () => pages.refetch() }}
      />
    ) : (
      <ThreadListSkeleton />
    );
  }
  const threads = pages.data.pages.flatMap((page) => page.threads);
  if (threads.length === 0) {
    return <EmptyThreadList filters={filters} />;
  }
  return (
    <VirtualThreadList
      threads={threads}
      filters={filters}
      scrollRef={scrollRef}
      headerHeight={headerHeight}
      // After a failure the next page waits for the user: asking again at once would loop.
      loadMore={
        pages.hasNextPage && !pages.isFetchingNextPage && !pages.isFetchNextPageError
          ? () => pages.fetchNextPage()
          : undefined
      }
      onRetryLoadMore={pages.isFetchNextPageError ? () => pages.fetchNextPage() : undefined}
    />
  );
}

/** The height of an element, kept as it changes: 0 while there is none. */
function useHeight(ref: RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) {
      return;
    }
    const observer = new ResizeObserver(() => setHeight(element.getBoundingClientRect().height));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return height;
}

/**
 * Where the threads start as the filters change: another view at its top, the same view filtered
 * otherwise at its first thread, a header above the threads staying as it was.
 */
function useStartOnFilterChange(
  scrollRef: RefObject<HTMLDivElement | null>,
  { view, mailboxId, unreadOnly }: ThreadFilters,
  headerHeight: number,
): void {
  const shown = useRef({ view, mailboxId, unreadOnly });
  useLayoutEffect(() => {
    const previous = shown.current;
    shown.current = { view, mailboxId, unreadOnly };
    const scroller = scrollRef.current;
    if (scroller === null) {
      return;
    }
    if (previous.view !== view || previous.mailboxId !== mailboxId) {
      scroller.scrollTop = 0;
    } else if (previous.unreadOnly !== unreadOnly) {
      scroller.scrollTop = Math.min(scroller.scrollTop, headerHeight);
    }
  }, [scrollRef, view, mailboxId, unreadOnly, headerHeight]);
}
