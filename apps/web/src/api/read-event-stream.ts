import type * as z from 'zod';
import { ApiError } from './api-error.ts';
import { apiResponse } from './fetch-api.ts';
import { ServerUnreachableError } from './server-unreachable-error.ts';

/** One event of a stream, as the server-sent events format writes it. */
interface StreamEvent {
  type: string;
  data: string;
}

/**
 * A signal cut once `timeoutMs` pass without news, each news starting the wait again: a stream
 * whose server keeps telling stays open, one whose connection died silently ends.
 */
function watchSilence(timeoutMs: number) {
  const silence = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const heard = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const cause = new DOMException('The stream fell silent', 'TimeoutError');
      silence.abort(new ServerUnreachableError(cause));
    }, timeoutMs);
  };
  heard();
  return { signal: silence.signal, heard, stop: () => clearTimeout(timer) };
}

/**
 * The lines of a text stream, without their end, `\n` or `\r\n`, wherever its chunks are cut.
 * @param heard Called at each chunk received.
 */
async function* linesOf(
  body: ReadableStream<BufferSource>,
  heard: () => void,
): AsyncGenerator<string> {
  // Read chunk by chunk: Safari cannot iterate over a stream with `for await`.
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    let pending = '';
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      heard();
      const lines = (pending + read.value).split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) {
        yield line.endsWith('\r') ? line.slice(0, -1) : line;
      }
    }
  } finally {
    // Given up halfway, the stream is closed instead of being left open to the server.
    await reader.cancel();
  }
}

/** The name and value of a field on a line; a line starting with a colon is a comment, of no name. */
function fieldOf(line: string): { name: string; value: string } {
  const colon = line.indexOf(':');
  if (colon === -1) {
    return { name: line, value: '' };
  }
  const value = line.slice(colon + 1);
  return { name: line.slice(0, colon), value: value.startsWith(' ') ? value.slice(1) : value };
}

/** The events of a stream: fields on lines, `data` lines joined, a blank line ending each event. */
async function* eventsOf(
  body: ReadableStream<BufferSource>,
  heard: () => void,
): AsyncGenerator<StreamEvent> {
  let type = 'message';
  let data: string[] = [];
  for await (const line of linesOf(body, heard)) {
    if (line === '') {
      if (data.length > 0) {
        yield { type, data: data.join('\n') };
      }
      type = 'message';
      data = [];
      continue;
    }
    const { name, value } = fieldOf(line);
    if (name === 'data') {
      data.push(value);
    } else if (name === 'event') {
      type = value;
    }
  }
}

/**
 * Reads the server-sent events at `path` of the api, each checked against the contract, until the
 * stream ends. No event is given once `signal` is cut.
 * @param idleTimeoutMs How long the stream may stay silent before it counts as lost: longer than
 * the heartbeat of the server.
 * @throws ApiError when the api answers with an error, before the stream or within it;
 * ServerUnreachableError when it does not answer, or falls silent.
 */
export async function* readEventStream<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  signal: AbortSignal,
  idleTimeoutMs: number,
): AsyncGenerator<z.output<Schema>> {
  const silence = watchSilence(idleTimeoutMs);
  const init = {
    headers: { accept: 'text/event-stream' },
    signal: AbortSignal.any([signal, silence.signal]),
  };
  try {
    const response = await apiResponse(path, init, signal);
    // An answer without a body tells no event.
    if (response.body === null) {
      return;
    }
    for await (const event of eventsOf(response.body, silence.heard)) {
      signal.throwIfAborted();
      // NestJS ends a stream that fails once started with an `error` event, its data a plain text.
      if (event.type === 'error') {
        throw new ApiError('INTERNAL_ERROR', 500);
      }
      yield schema.parse(JSON.parse(event.data));
    }
  } finally {
    silence.stop();
  }
}
