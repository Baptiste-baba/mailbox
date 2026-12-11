import { afterEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod';
import { ApiError } from './api-error.ts';
import { readEventStream } from './read-event-stream.ts';
import { ServerUnreachableError } from './server-unreachable-error.ts';

const countSchema = z.object({ count: z.number() });
const encoder = new TextEncoder();
// Far longer than any test: the stream never counts as silent unless a test says so.
const PATIENT_MS = 10_000;

/** The api answering with a stream its source writes. */
function answerWith(source: UnderlyingDefaultSource<Uint8Array>) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    const body = new ReadableStream<Uint8Array>({
      ...source,
      start: (controller) => {
        // As a real fetch does: the body of an answer given up fails with the reason.
        init?.signal?.addEventListener('abort', () => controller.error(init.signal?.reason));
        return source.start?.(controller);
      },
    });
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** The api answering with a stream cut into `chunks`, wherever they fall, then ended. */
function streamChunks(chunks: string[]) {
  return answerWith({
    start: (controller) => {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

async function readAll(idleTimeoutMs = PATIENT_MS, signal = new AbortController().signal) {
  const events: z.output<typeof countSchema>[] = [];
  for await (const event of readEventStream('/counts', countSchema, signal, idleTimeoutMs)) {
    events.push(event);
  }
  return events;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('readEventStream', () => {
  test('asks the api for a stream of events, and gives each one, wherever the chunks are cut', async () => {
    const fetchMock = streamChunks([
      'id: 1\ndata: {"cou',
      'nt":1}\n\n: a comment\r\ndata: {"count":2}\r',
      '\n\r\ndata: {"count":3}\n\n',
    ]);

    await expect(readAll()).resolves.toEqual([{ count: 1 }, { count: 2 }, { count: 3 }]);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/counts');
    expect(new Headers(init?.headers).get('accept')).toBe('text/event-stream');
  });
});

describe('readEventStream, given up by its reader', () => {
  test('gives no event once the reader has left', async () => {
    streamChunks(['data: {"count":1}\n\ndata: {"count":2}\n\n']);
    const controller = new AbortController();
    const told: number[] = [];

    const events = readEventStream('/counts', countSchema, controller.signal, PATIENT_MS);
    const reading = (async () => {
      for await (const event of events) {
        told.push(event.count);
        controller.abort();
      }
    })();

    await expect(reading).rejects.toThrow();
    expect(told).toEqual([1]);
  });

  test('closes the stream it gives up halfway, instead of leaving it open to the server', async () => {
    const cancel = vi.fn();
    answerWith({
      start: (controller) => controller.enqueue(encoder.encode('data: {"count":1}\n\n')),
      cancel,
    });

    for await (const event of readEventStream(
      '/counts',
      countSchema,
      new AbortController().signal,
      PATIENT_MS,
    )) {
      expect(event).toEqual({ count: 1 });
      break;
    }

    expect(cancel).toHaveBeenCalled();
  });
});

describe('readEventStream, when the stream falls silent', () => {
  test('gives the stream up as unreachable once it tells nothing for the time allowed', async () => {
    answerWith({
      start: (controller) => controller.enqueue(encoder.encode('data: {"count":1}\n\n')),
    });

    await expect(readAll(50)).rejects.toBeInstanceOf(ServerUnreachableError);
  });

  test('gives up a server that never answers within the time allowed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          }),
      ),
    );

    await expect(readAll(50)).rejects.toBeInstanceOf(ServerUnreachableError);
  });

  test('keeps a stream open as long as the server keeps telling, if only heartbeats', async () => {
    let beats = 0;
    let timer: ReturnType<typeof setInterval> | undefined;
    answerWith({
      start: (controller) => {
        timer = setInterval(() => {
          beats += 1;
          controller.enqueue(encoder.encode(`data: {"count":${beats}}\n\n`));
          if (beats === 6) {
            clearInterval(timer);
            controller.close();
          }
        }, 20);
      },
    });

    await expect(readAll(80)).resolves.toHaveLength(6);
  });
});

describe('readEventStream, when the api fails', () => {
  test('turns an error the api answers before the stream into an ApiError with its code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ code: 'THREAD_NOT_FOUND', message: 'Thread not found' }, { status: 404 }),
      ),
    );

    await expect(readAll()).rejects.toEqual(new ApiError('THREAD_NOT_FOUND', 404));
  });

  test('tells a server that does not answer apart from an error it answers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    await expect(readAll()).rejects.toBeInstanceOf(ServerUnreachableError);
  });

  test('fails when the api says the stream failed after it started', async () => {
    streamChunks(['data: {"count":1}\n\n', 'event: error\ndata: Internal server error\n\n']);

    await expect(readAll()).rejects.toEqual(new ApiError('INTERNAL_ERROR', 500));
  });

  test('rejects an event that breaks the contract', async () => {
    streamChunks(['data: {"count":"one"}\n\n']);

    await expect(readAll()).rejects.toThrow();
  });
});
