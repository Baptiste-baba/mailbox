import { AI_STATUS_PATH, aiStatusSchema } from '@mailbox/shared';
import { queryOptions } from '@tanstack/react-query';
import { fetchApi } from './fetch-api.ts';

/**
 * Whether the AI is set up on this instance: asked once. It changes only when the server restarts,
 * after which the app reads everything again.
 */
export const aiStatusQuery = queryOptions({
  queryKey: ['ai', 'status'],
  queryFn: ({ signal }) => fetchApi(AI_STATUS_PATH, aiStatusSchema, signal),
  staleTime: Number.POSITIVE_INFINITY,
});
