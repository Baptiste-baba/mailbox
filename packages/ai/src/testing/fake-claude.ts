import * as z from 'zod';
import {
  errorBody,
  messageBody,
  OVERLOAD,
  type ReplyContext,
  type ScriptedReply,
  streamEvents,
} from './claude-wire-format.ts';

type ScriptedError = { status: number; type: string; errorCode: string | undefined };
type ScriptedAnswer =
  | { kind: 'reply'; reply: ScriptedReply }
  | ({ kind: 'error' } & ScriptedError)
  | { kind: 'no-connection' };

const ANTHROPIC_HOST = 'api.anthropic.com';
const MESSAGES_PATH = '/v1/messages';
const REQUEST_ID = { 'request-id': 'req_fake' };
const requestSchema = z.object({ model: z.string(), stream: z.boolean().optional() });

/** A request as Claude received it; its signal tells whether the client cut it. */
export type ReceivedRequest = {
  body: unknown;
  headers: Headers;
  signal: AbortSignal | undefined;
  /** When it was received, on the clock of `performance.now()`. */
  receivedAt: number;
};

function urlOf(input: string | URL | Request): URL {
  return new URL(input instanceof Request ? input.url : input);
}

function requestOf(init: RequestInit | undefined): { text: string; body: unknown } {
  const text = String(init?.body);
  return { text, body: JSON.parse(text) };
}

function errorResponse(error: ScriptedError): Response {
  // Each scripted answer meets one request: the SDK obeys this header and does not retry.
  const headers = { ...REQUEST_ID, 'x-should-retry': 'false' };
  return Response.json(errorBody(error.type, error.errorCode), { status: error.status, headers });
}

// Like a real connection, a stream that Claude keeps writing breaks when the request is cut.
function eventStream(events: string[], stalls: boolean, signal: AbortSignal | undefined) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) controller.enqueue(encoder.encode(event));
      if (!stalls) return controller.close();
      signal?.addEventListener('abort', () => controller.error(signal.reason), { once: true });
    },
  });
}

function untilCut(signal: AbortSignal | undefined): Promise<Response> {
  return new Promise((_, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

async function replyResponse(
  reply: ScriptedReply,
  streamed: boolean,
  context: ReplyContext,
  signal: AbortSignal | undefined,
): Promise<Response> {
  if (streamed) {
    const body = eventStream(streamEvents(reply, context), reply.after === 'stall', signal);
    return new Response(body, { headers: { ...REQUEST_ID, 'content-type': 'text/event-stream' } });
  }
  if (reply.after === 'stall') return untilCut(signal);
  // Given at once, an answer cut short by an overload is no answer: the API reports the overload.
  if (reply.after === 'overload') {
    return errorResponse({ status: 529, type: OVERLOAD, errorCode: undefined });
  }
  return Response.json(messageBody(reply, context), { headers: REQUEST_ID });
}

/**
 * Claude as the SDK reaches it, answered by the test in the formats of the API: no request leaves
 * the machine. Each request takes the next scripted answer.
 */
export class FakeClaude {
  /** The requests received, oldest first. */
  readonly requests: ReceivedRequest[] = [];
  private readonly answers: ScriptedAnswer[] = [];
  private held: Promise<void> | undefined;

  /**
   * Claude writes these pieces of text in turn, then ends its answer, stops at its token limit,
   * stalls: keeps writing until the request is cut, or is cut short by an overload of the API.
   */
  reply(
    chunks: string[],
    ending: 'end_turn' | 'max_tokens' | 'stall' | 'overload' = 'end_turn',
  ): void {
    const stopReason = ending === 'max_tokens' ? ending : 'end_turn';
    const after = ending === 'stall' || ending === 'overload' ? ending : 'end';
    this.answers.push({ kind: 'reply', reply: { chunks, stopReason, after } });
  }

  /** Claude writes this value as JSON, as a structured answer. */
  replyJson(value: unknown): void {
    this.reply([JSON.stringify(value)]);
  }

  /** Claude declines the request before writing anything. */
  refuse(): void {
    this.answers.push({
      kind: 'reply',
      reply: { chunks: [], stopReason: 'refusal', after: 'end' },
    });
  }

  /** The API answers with this error, such as 529 `overloaded_error`. */
  fail(status: number, type: string, errorCode?: string): void {
    this.answers.push({ kind: 'error', status, type, errorCode });
  }

  /** The connection fails before any answer. */
  failToConnect(): void {
    this.answers.push({ kind: 'no-connection' });
  }

  /**
   * Claude takes its time: from now on, a request is answered only once the returned function is
   * called, unless it is cut first.
   */
  hold(): () => void {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.held = promise;
    return () => {
      this.held = undefined;
      resolve();
    };
  }

  /** To give as the `fetch` of a client. */
  readonly fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = urlOf(input);
    if (url.hostname !== ANTHROPIC_HOST || url.pathname !== MESSAGES_PATH) {
      throw new Error(`The fake Claude has no answer for ${url.href}`);
    }
    const { text, body } = requestOf(init);
    const signal = init?.signal ?? undefined;
    const receivedAt = performance.now();
    this.requests.push({ body, headers: new Headers(init?.headers), signal, receivedAt });
    if (this.held !== undefined) await Promise.race([this.held, untilCut(signal)]);
    const answer = this.answers.shift();
    if (answer === undefined) throw new Error('The fake Claude has no answer left');
    if (answer.kind === 'no-connection') throw new TypeError('fetch failed');
    if (answer.kind === 'error') return errorResponse(answer);
    const { model, stream } = requestSchema.parse(body);
    const context = { model, inputTokens: Math.ceil(text.length / 4) };
    return replyResponse(answer.reply, stream === true, context, signal);
  };

  /**
   * Answers the requests to Claude made through the global `fetch`, until the returned function
   * restores it: all of them, or only those read as a stream. The others go on to the `fetch`
   * found at install, which another fake may answer. The SDK client takes `globalThis.fetch` when
   * it is constructed, not at each request: install the fake before creating the client.
   */
  install(requests: 'all' | 'streamed' = 'all'): () => void {
    const previousFetch = globalThis.fetch;
    const answers = (input: string | URL | Request, init: RequestInit | undefined) =>
      urlOf(input).hostname === ANTHROPIC_HOST &&
      (requests === 'all' || requestSchema.parse(requestOf(init).body).stream === true);
    globalThis.fetch = (input, init) =>
      answers(input, init) ? this.fetch(input, init) : previousFetch(input, init);
    return () => {
      globalThis.fetch = previousFetch;
    };
  }
}
