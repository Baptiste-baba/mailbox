import { queryOptions, skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

/**
 * Whether the reader asked for the summaries of a thread, with « Résumer », and the thread has no
 * summary yet: every opening of its stream asks for them meanwhile, so that a reply coming while
 * they are written, a retry, or coming back to the thread does not lose the click. Set by the app
 * alone, never read from the api: kept for the session, whatever the cache reads again.
 */
export function summariesAskedQuery(threadId: string) {
  return queryOptions<boolean>({
    queryKey: ['summaries', 'asked', threadId],
    queryFn: skipToken,
    gcTime: Number.POSITIVE_INFINITY,
  });
}

/**
 * Whether the reader asked for the summaries of the thread, and how to ask for them. The click
 * holds until the thread has a summary: followed from then on, it needs no asking.
 */
export function useSummariesAsked(threadId: string, hasSummary: boolean) {
  const queryClient = useQueryClient();
  const asked = useQuery(summariesAskedQuery(threadId)).data === true;
  // Done once the thread says it has a summary, not as soon as the stream tells one: the box then
  // never goes for a moment, between the click let go and the thread followed.
  useEffect(() => {
    if (hasSummary && asked) {
      queryClient.setQueryData(summariesAskedQuery(threadId).queryKey, false);
    }
  }, [queryClient, threadId, hasSummary, asked]);
  const ask = () => queryClient.setQueryData(summariesAskedQuery(threadId).queryKey, true);
  return { asked, ask };
}
