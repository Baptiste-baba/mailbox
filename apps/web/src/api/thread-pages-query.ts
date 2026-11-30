import { type ThreadPage, type ThreadView, threadPageSchema } from '@mailbox/shared';
import { type InfiniteData, infiniteQueryOptions, type QueryKey } from '@tanstack/react-query';
import { fetchApi } from './fetch-api.ts';

const PAGE_SIZE = 50;

export interface ThreadFilters {
  view: ThreadView;
  mailboxId: string | undefined;
  unreadOnly: boolean;
}

function threadsPath(filters: ThreadFilters, cursor: string | null): string {
  const query = new URLSearchParams({ view: filters.view, limit: String(PAGE_SIZE) });
  if (filters.mailboxId !== undefined) {
    query.set('mailboxId', filters.mailboxId);
  }
  if (filters.unreadOnly) {
    query.set('unreadOnly', 'true');
  }
  if (cursor !== null) {
    query.set('cursor', cursor);
  }
  return `/threads?${query}`;
}

/** Starts the key of every list of threads kept in the cache. */
export const THREAD_PAGES_KEY = 'threads';

// A list of every mailbox has no mailbox among its filters.
/** Whether a list of threads shows the mail of a mailbox: its own list, or every mailbox's. */
export function showsMailbox(filters: ThreadFilters, mailboxId: string): boolean {
  return filters.mailboxId === undefined || filters.mailboxId === mailboxId;
}

/** The keys of the lists kept in the cache that show the mail of a mailbox, whatever their view. */
export function threadPagesShowing(mailboxId: string): QueryKey[] {
  return [
    [THREAD_PAGES_KEY, { mailboxId }],
    [THREAD_PAGES_KEY, { mailboxId: undefined }],
  ];
}

/** The threads of a view, page after page, most recent first. */
export function threadPagesQuery(filters: ThreadFilters) {
  return infiniteQueryOptions<ThreadPage, Error, InfiniteData<ThreadPage>, QueryKey, string | null>(
    {
      queryKey: [THREAD_PAGES_KEY, filters],
      queryFn: ({ pageParam, signal }) =>
        fetchApi(threadsPath(filters, pageParam), threadPageSchema, signal),
      initialPageParam: null,
      getNextPageParam: (lastPage) => lastPage.nextCursor,
    },
  );
}
