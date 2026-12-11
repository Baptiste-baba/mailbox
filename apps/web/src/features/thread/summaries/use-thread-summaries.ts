import {
  type Message,
  SUMMARIES_HEARTBEAT_MS,
  summaryEventSchema,
  type Thread,
  threadSummariesPath,
} from '@mailbox/shared';
import { useQuery } from '@tanstack/react-query';
import { type Dispatch, useEffect, useReducer, useRef } from 'react';
import { aiStatusQuery } from '../../../api/ai-status-query.ts';
import { readEventStream } from '../../../api/read-event-stream.ts';
import {
  initialSummaries,
  nextSummaries,
  type Summaries,
  type SummariesAction,
} from './summaries-state.ts';

// Three heartbeats missed: the connection died, as a phone that changed networks may leave it.
const SUMMARIES_IDLE_TIMEOUT_MS = 3 * SUMMARIES_HEARTBEAT_MS;

export interface ThreadSummaries extends Summaries {
  /**
   * Asks for the summaries again, after they failed. Absent while the stream still tells: a
   * retry would cut a part still under way, whose words are already paid for.
   */
  retry: (() => void) | undefined;
}

function messageIdsOf(messages: Message[]): string[] {
  return messages.map((message) => message.id);
}

async function tellEvents(
  threadId: string,
  signal: AbortSignal,
  dispatch: Dispatch<SummariesAction>,
): Promise<void> {
  // The summaries write their dates in the time zone of the reader.
  const query = new URLSearchParams({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  const path = `${threadSummariesPath(encodeURIComponent(threadId))}?${query}`;
  const events = readEventStream(path, summaryEventSchema, signal, SUMMARIES_IDLE_TIMEOUT_MS);
  for await (const event of events) {
    dispatch({ type: 'told', event });
  }
}

/** Opens a stream of the summaries of a thread: give it up through the controller it returns. */
function openSummaries(
  threadId: string,
  messages: Message[],
  dispatch: Dispatch<SummariesAction>,
): AbortController {
  const controller = new AbortController();
  dispatch({ type: 'opened', messageIds: messageIdsOf(messages) });
  // However the stream stops, at its end or broken (server unreachable or silent, stream cut,
  // contract broken), what it did not tell shows as unavailable, with a retry; once given up,
  // nothing shows.
  const ended = () => {
    if (!controller.signal.aborted) {
      dispatch({ type: 'ended' });
    }
  };
  tellEvents(threadId, controller.signal, dispatch).then(ended, ended);
  return controller;
}

/**
 * The summaries of `thread`, as the api tells them, or undefined when the AI is not set up. The
 * stream opens with the thread, opens again when its messages change, as when a reply comes, and
 * stops when the thread is left.
 */
export function useThreadSummaries(thread: Thread): ThreadSummaries | undefined {
  const configured = useQuery(aiStatusQuery).data?.configured === true;
  const { id, messages } = thread;
  const [state, dispatch] = useReducer(nextSummaries, messageIdsOf(messages), initialSummaries);
  // The stream being read: the one the thread opened, or the one a retry opened since.
  const stream = useRef<AbortController>(undefined);
  useEffect(() => {
    if (!configured) {
      return;
    }
    stream.current = openSummaries(id, messages, dispatch);
    return () => stream.current?.abort();
  }, [configured, id, messages]);
  if (!configured) {
    return undefined;
  }
  const retry = () => {
    stream.current?.abort();
    stream.current = openSummaries(id, messages, dispatch);
  };
  return {
    conversation: state.conversation,
    messages: state.messages,
    retry: state.streaming ? undefined : retry,
  };
}
