import type { SummaryEvent } from '@mailbox/shared';
import { vi } from 'vitest';

/** A stream of summaries the api tells the app, event by event, as the test says. */
export interface FakeSummaryStream {
  /** What the app asked for: the thread in the path, the time zone in the query. */
  url: URL;
  send: (event: SummaryEvent) => void;
  /** Ends the stream, as the api does once everything is told. */
  end: () => void;
  /** Breaks the stream, as a lost connection does. */
  fail: () => void;
  /** Whether the app stopped reading, as it does when it leaves the thread. */
  left: () => boolean;
}

function openStream(url: URL, signal: AbortSignal | undefined) {
  const encoder = new TextEncoder();
  let source: ReadableStreamDefaultController<Uint8Array> | undefined;
  // `start` runs within the constructor: `source` is set once the stream exists.
  const body = new ReadableStream<Uint8Array>({
    start: (controller) => {
      source = controller;
    },
  });
  // As a real fetch does: the body of an answer the app gave up on fails with the reason.
  signal?.addEventListener('abort', () => source?.error(signal.reason));
  const stream: FakeSummaryStream = {
    url,
    send: (event) => source?.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)),
    end: () => source?.close(),
    fail: () => source?.error(new TypeError('network error')),
    left: () => signal?.aborted === true,
  };
  const response = new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  return { stream, response };
}

/**
 * Answers each request of the app for summaries with a stream the test tells, keeping them in the
 * order they were opened.
 */
export function summaryStreams() {
  const opened: FakeSummaryStream[] = [];
  return {
    answer: (url: URL, signal: AbortSignal | undefined): Response => {
      const { stream, response } = openStream(url, signal);
      opened.push(stream);
      return response;
    },
    /** The `count`th stream the app opens, once it has. */
    opening: (count: number): Promise<FakeSummaryStream> =>
      vi.waitFor(() => {
        const stream = opened[count - 1];
        if (stream === undefined) {
          throw new Error(`The app opened ${opened.length} streams of summaries, not ${count}`);
        }
        return stream;
      }),
  };
}
