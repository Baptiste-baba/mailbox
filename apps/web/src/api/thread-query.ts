import { type Thread, threadSchema } from '@mailbox/shared';
import { type QueryClient, type QueryKey, queryOptions } from '@tanstack/react-query';
import { fetchApi } from './fetch-api.ts';

/** Starts the key of every thread kept in the cache. */
export const THREAD_KEY = 'thread';

export function threadQuery(threadId: string) {
  return queryOptions({
    queryKey: [THREAD_KEY, threadId],
    queryFn: ({ signal }) =>
      fetchApi(`/threads/${encodeURIComponent(threadId)}`, threadSchema, signal),
  });
}

/** The keys of the threads kept in the cache that belong to a mailbox. */
export function threadsOf(queryClient: QueryClient, mailboxId: string): QueryKey[] {
  return queryClient
    .getQueriesData<Thread>({ queryKey: [THREAD_KEY] })
    .filter(([, thread]) => thread?.mailboxId === mailboxId)
    .map(([queryKey]) => queryKey);
}
