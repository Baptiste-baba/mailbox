import { SERVER_EVENTS_PATH, type ServerEvent, serverEventSchema } from '@mailbox/shared';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiUrl } from './fetch-api.ts';
import { mailboxesQuery } from './mailboxes-query.ts';
import { MESSAGE_BODY_KEY } from './message-body-query.ts';
import { threadPagesShowing } from './thread-pages-query.ts';
import { THREAD_KEY } from './thread-query.ts';

/** Reads again whatever the server may have changed meanwhile: all but the bodies of mail. */
function readEverythingAgain(queryClient: QueryClient): Promise<void> {
  // A mail never changes: its body, maybe large, is not downloaded again.
  return queryClient.invalidateQueries({
    predicate: (query) => query.queryKey[0] !== MESSAGE_BODY_KEY,
  });
}

/** Reads again, from the api, what the app shows that the event says changed. */
async function follow(queryClient: QueryClient, event: ServerEvent): Promise<void> {
  if (event.type === 'mailboxChanged') {
    await Promise.all([
      queryClient.invalidateQueries(mailboxesQuery),
      ...threadPagesShowing(event.mailboxId).map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
      queryClient.invalidateQueries({ queryKey: [THREAD_KEY] }),
    ]);
  } else if (event.type === 'resync') {
    await readEverythingAgain(queryClient);
  }
}

const FIRST_REOPENING_DELAY_MS = 1000;
const LONGEST_REOPENING_DELAY_MS = 30_000;

/**
 * Listens to the server events, on a stream opened again whenever it is lost; everything is then
 * read again, as changes may have been missed meanwhile. Gives what stops listening.
 */
function listenToServerEvents(queryClient: QueryClient): () => void {
  let source: EventSource | undefined;
  let reopening: ReturnType<typeof setTimeout> | undefined;
  let delayMs = FIRST_REOPENING_DELAY_MS;
  let lost = false;
  const open = () => {
    const opened = new EventSource(apiUrl(SERVER_EVENTS_PATH));
    source = opened;
    opened.onmessage = (message: MessageEvent<string>) => {
      void follow(queryClient, serverEventSchema.parse(JSON.parse(message.data)));
    };
    // The browser opens a stream lost to the network again by itself, but gives up on an answer
    // that is no stream, such as the 502 of a proxy while the api restarts: a new one then opens.
    opened.onerror = () => {
      lost = true;
      if (opened.readyState === EventSource.CLOSED) {
        reopening = setTimeout(open, delayMs);
        delayMs = Math.min(delayMs * 2, LONGEST_REOPENING_DELAY_MS);
      }
    };
    opened.onopen = () => {
      delayMs = FIRST_REOPENING_DELAY_MS;
      if (lost) {
        lost = false;
        void readEverythingAgain(queryClient);
      }
    };
  };
  open();
  return () => {
    clearTimeout(reopening);
    source?.close();
  };
}

/**
 * Keeps what the app shows in line with the server as it changes: new mail, mail read or archived
 * elsewhere, the synchronisation of a mailbox. Only what is on screen is read again at once; the
 * rest, when it shows.
 */
export function useServerEvents(): void {
  const queryClient = useQueryClient();
  useEffect(() => listenToServerEvents(queryClient), [queryClient]);
}
