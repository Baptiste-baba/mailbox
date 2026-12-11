import type { ThreadSummary } from '@mailbox/shared';
import { useQuery } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { type RefObject, useEffect } from 'react';
import { mailboxesQuery, selectMailboxesById } from '../../api/mailboxes-query.ts';
import type { ThreadFilters } from '../../api/thread-pages-query.ts';
import { LoadMoreError } from './thread-list-states.tsx';
import { ThreadRow } from './thread-row.tsx';
import { useThreadKeyboard } from './use-thread-keyboard.ts';

const ROW_HEIGHT_ESTIMATE = 116;
/** Room between two cards. */
const ROW_GAP = 8;
/** Room above the first row, so that its focus ring is not cut by the scroll area. */
const LIST_PADDING_TOP = 4;
/** The next page is asked for while this many rows remain below the visible ones. */
const LOAD_AHEAD_ROWS = 10;

interface VirtualThreadListProps {
  threads: ThreadSummary[];
  filters: ThreadFilters;
  /** The element that scrolls the threads. */
  scrollRef: RefObject<HTMLDivElement | null>;
  /** Height of what comes before the threads in their scroll. */
  headerHeight: number;
  /** Asks for the next page; absent when there is none, or while it loads. */
  loadMore: (() => void) | undefined;
  /** Asks again for the next page after it failed to load; absent otherwise. */
  onRetryLoadMore: (() => void) | undefined;
}

/** Asks for the next page while the last row in view is close to the end of the list. */
function useLoadAhead(
  loadMore: (() => void) | undefined,
  lastVisibleIndex: number,
  count: number,
): void {
  useEffect(() => {
    if (loadMore !== undefined && lastVisibleIndex >= count - LOAD_AHEAD_ROWS) {
      loadMore();
    }
  }, [loadMore, lastVisibleIndex, count]);
}

/** Places the rows of `threads` in their scroll, below a header `headerHeight` tall. */
function useThreadVirtualizer(
  threads: ThreadSummary[],
  scrollRef: RefObject<HTMLDivElement | null>,
  headerHeight: number,
) {
  return useVirtualizer({
    count: threads.length,
    getScrollElement: () => scrollRef.current,
    // The scroll outlives the rows, which give way to the loading cards as the filter changes: the
    // rows start where it stands, rather than taking it back to the top.
    initialOffset: () => scrollRef.current?.scrollTop ?? 0,
    estimateSize: () => ROW_HEIGHT_ESTIMATE,
    getItemKey: (index) => threads[index]?.id ?? index,
    scrollMargin: headerHeight,
    paddingStart: LIST_PADDING_TOP,
    gap: ROW_GAP,
    overscan: 6,
  });
}

/**
 * The threads, of which only the rows in view, and a few around, are in the page: the list stays
 * fluid at any length.
 */
export function VirtualThreadList(props: VirtualThreadListProps) {
  const { threads, filters, scrollRef, headerHeight, loadMore, onRetryLoadMore } = props;
  const mailboxes = useQuery({ ...mailboxesQuery, select: selectMailboxesById }).data;
  const virtualizer = useThreadVirtualizer(threads, scrollRef, headerHeight);
  const rows = virtualizer.getVirtualItems();
  useLoadAhead(loadMore, rows.at(-1)?.index ?? 0, threads.length);
  useThreadKeyboard(threads, filters.view, (index) => virtualizer.scrollToIndex(index));
  const now = new Date();
  return (
    <>
      <ol className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {rows.map((row) => {
          const thread = threads[row.index];
          return (
            thread !== undefined && (
              <li
                key={row.key}
                ref={virtualizer.measureElement}
                data-index={row.index}
                // The focused row goes on top, or the row after it would paint over its focus ring.
                className="absolute inset-x-4 top-0 focus-within:z-10 compact:inset-x-2"
                style={{ transform: `translateY(${row.start - headerHeight}px)` }}
              >
                <ThreadRow
                  thread={thread}
                  view={filters.view}
                  mailbox={mailboxes?.get(thread.mailboxId)}
                  now={now}
                />
              </li>
            )
          );
        })}
      </ol>
      {onRetryLoadMore !== undefined && <LoadMoreError onRetry={onRetryLoadMore} />}
    </>
  );
}
