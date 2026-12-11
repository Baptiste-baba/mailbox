import {
  type Message,
  SUMMARIES_HEARTBEAT_MS,
  type SummaryEvent,
  summaryEventSchema,
  type Thread,
  threadSummariesPath,
} from '@mailbox/shared';
import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { type Dispatch, useEffect, useReducer, useRef } from 'react';
import { aiStatusQuery } from '../../../api/ai-status-query.ts';
import { readEventStream } from '../../../api/read-event-stream.ts';
import { threadQuery } from '../../../api/thread-query.ts';
import {
  holdsWritten,
  initialSummaries,
  nextSummaries,
  type Summaries,
  type SummariesAction,
} from './summaries-state.ts';
import { useFocusOnShow } from './use-focus-on-show.ts';
import { summariesAskedQuery, useSummariesAsked } from './use-summaries-asked.ts';

// Three heartbeats missed: the connection died, as a phone that changed networks may leave it.
const SUMMARIES_IDLE_TIMEOUT_MS = 3 * SUMMARIES_HEARTBEAT_MS;

/** The summaries of a thread in their boxes. */
export interface ThreadSummaries extends Summaries {
  /**
   * Asks for the summaries again, after they failed. Absent while the stream still tells: a
   * retry would only open another stream, waiting for the same summaries.
   */
  retry: (() => void) | undefined;
  /** Told the box of the thread as it shows: it takes the focus when the reader just asked. */
  onShown: (box: HTMLElement) => void;
}

/** The summaries of a thread, made on demand. */
export interface SummariesOnDemand {
  /** In their boxes once asked for, or from the opening of a thread followed; else undefined. */
  shown: ThreadSummaries | undefined;
  /** Asks for them, as « Résumer » does; absent once their boxes are there. */
  ask: (() => void) | undefined;
}

/** The thread whose summaries a stream tells, and where they go. */
interface Reading {
  queryClient: QueryClient;
  threadId: string;
  dispatch: Dispatch<SummariesAction>;
}

function messageIdsOf(messages: Message[]): string[] {
  return messages.map((message) => message.id);
}

// A summary kept makes the thread followed: its summaries come by themselves from then on. The api
// tells `notRequested` of a thread it does not follow, its summaries not asked for.
function followingTold(event: SummaryEvent): boolean | undefined {
  switch (event.type) {
    case 'conversation':
      return event.complete ? true : undefined;
    case 'conversationMissing':
    case 'messages':
      return true;
    case 'notRequested':
      return false;
    case 'heartbeat':
    case 'failed':
      return undefined;
  }
}

/**
 * Keeps in the cache whether the api follows the thread, as it just told: the box of the thread
 * then shows from its opening, or not at all.
 */
function follow({ queryClient, threadId }: Reading, following: boolean): void {
  const { queryKey } = threadQuery(threadId);
  const thread = queryClient.getQueryData(queryKey);
  if (thread !== undefined && thread.hasSummary !== following) {
    queryClient.setQueryData(queryKey, { ...thread, hasSummary: following });
  }
}

async function tellEvents(reading: Reading, signal: AbortSignal): Promise<void> {
  const { queryClient, threadId, dispatch } = reading;
  // The summaries write their dates in the time zone of the reader.
  const query = new URLSearchParams({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  // Read as the stream opens, not as the thread renders: the click holds until a summary is kept.
  if (queryClient.getQueryData(summariesAskedQuery(threadId).queryKey) === true) {
    query.set('ask', 'true');
  }
  const path = `${threadSummariesPath(encodeURIComponent(threadId))}?${query}`;
  const events = readEventStream(path, summaryEventSchema, signal, SUMMARIES_IDLE_TIMEOUT_MS);
  for await (const event of events) {
    dispatch({ type: 'told', event });
    const following = followingTold(event);
    if (following !== undefined) {
      follow(reading, following);
    }
  }
}

/** Opens a stream of the summaries of a thread: give it up through the controller it returns. */
function openSummaries(reading: Reading, messages: Message[]): AbortController {
  const controller = new AbortController();
  reading.dispatch({ type: 'opened', messageIds: messageIdsOf(messages) });
  // However the stream stops, at its end or broken (server unreachable or silent, stream cut,
  // contract broken), what it did not tell shows as unavailable, with a retry; once given up,
  // nothing shows.
  const ended = () => {
    if (!controller.signal.aborted) {
      reading.dispatch({ type: 'ended' });
    }
  };
  tellEvents(reading, controller.signal).then(ended, ended);
  return controller;
}

/**
 * Keeps a stream of the summaries of a thread open while `open`, opened again when the messages
 * change, as when a reply comes, and stopped when the thread is left. Gives what opens it again.
 */
function useSummariesStream(open: boolean, reading: Reading, messages: Message[]): () => void {
  const { queryClient, threadId, dispatch } = reading;
  // The stream being read: the one the thread opened, or the one a retry opened since.
  const stream = useRef<AbortController>(undefined);
  useEffect(() => {
    if (!open) {
      return;
    }
    stream.current = openSummaries({ queryClient, threadId, dispatch }, messages);
    return () => stream.current?.abort();
  }, [open, queryClient, threadId, dispatch, messages]);
  return () => {
    stream.current?.abort();
    stream.current = openSummaries(reading, messages);
  };
}

/**
 * The summaries of `thread`, or undefined when the AI is not set up. Nothing is asked of the api
 * for a thread never summarized until the reader asks; a thread followed has its box from the
 * start, and a box showing a summary stays.
 */
export function useThreadSummaries(thread: Thread): SummariesOnDemand | undefined {
  const configured = useQuery(aiStatusQuery).data?.configured === true;
  const { id, messages, hasSummary } = thread;
  const asked = useSummariesAsked(id, hasSummary);
  const focus = useFocusOnShow();
  const queryClient = useQueryClient();
  const [state, dispatch] = useReducer(nextSummaries, messageIdsOf(messages), initialSummaries);
  const shown = configured && (hasSummary || asked.asked || holdsWritten(state));
  const reopen = useSummariesStream(shown, { queryClient, threadId: id, dispatch }, messages);
  if (!configured) {
    return undefined;
  }
  if (!shown) {
    const ask = () => {
      // Lines in waiting from the first frame of the box, whatever an earlier stream left there.
      dispatch({ type: 'opened', messageIds: messageIdsOf(messages) });
      focus.request();
      asked.ask();
    };
    return { shown: undefined, ask };
  }
  const { conversation, messages: messageSummaries, streaming } = state;
  const retry = streaming ? undefined : reopen;
  return {
    shown: { conversation, messages: messageSummaries, retry, onShown: focus.onShown },
    ask: undefined,
  };
}
