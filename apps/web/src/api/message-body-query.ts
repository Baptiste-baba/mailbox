import { messageBodySchema } from '@mailbox/shared';
import { queryOptions } from '@tanstack/react-query';
import { fetchApi } from './fetch-api.ts';

/** Starts the key of every body of a message kept in the cache. */
export const MESSAGE_BODY_KEY = 'message-body';

/** The HTML body of a message, read when it is opened. A mail never changes: it is read once. */
export function messageBodyQuery(messageId: string) {
  return queryOptions({
    queryKey: [MESSAGE_BODY_KEY, messageId],
    queryFn: ({ signal }) =>
      fetchApi(`/messages/${encodeURIComponent(messageId)}/body`, messageBodySchema, signal),
    staleTime: Number.POSITIVE_INFINITY,
  });
}
