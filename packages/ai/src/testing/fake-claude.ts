import * as z from 'zod';
import {
  errorBody,
  messageBody,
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
};

function urlOf(input: string | URL | Request): URL {
  return new URL(input instanceof Request ? input.url : input);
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
    const body = eventStream(streamEvents(reply, context), reply.stalls, signal);
    return new Response(body, { headers: { ...REQUEST_ID, 'content-type': 'text/event-stream' } });
  }
  if (reply.stalls) return untilCut(signal);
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

  /**
   * Claude writes these pieces of text in turn, then ends its answer, stops at its token limit, or
   * stalls: keeps writing until the request is cut.
   */
  reply(chunks: string[], ending: 'end_turn' | 'max_tokens' | 'stall' = 'end_turn'): void {
    const stopReason = ending === 'stall' ? 'end_turn' : ending;
    this.answers.push({ kind: 'reply', reply: { chunks, stopReason, stalls: ending === 'stall' } });
  }

  /** Claude writes this value as JSON, as a structured answer. */
  replyJson(value: unknown): void {
    this.reply([JSON.stringify(value)]);
  }

  /** Claude declines the request before writing anything. */
  refuse(): void {
    this.answers.push({
      kind: 'reply',
      reply: { chunks: [], stopReason: 'refusal', stalls: false },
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

  /** To give as the `fetch` of a client. */
  readonly fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = urlOf(input);
    if (url.hostname !== ANTHROPIC_HOST || url.pathname !== MESSAGES_PATH) {
      throw new Error(`The fake Claude has no answer for ${url.href}`);
    }
    const text = String(init?.body);
    const body: unknown = JSON.parse(text);
    const signal = init?.signal ?? undefined;
    this.requests.push({ body, headers: new Headers(init?.headers), signal });
    const answer = this.answers.shift();
    if (answer === undefined) throw new Error('The fake Claude has no answer left');
    if (answer.kind === 'no-connection') throw new TypeError('fetch failed');
    if (answer.kind === 'error') return errorResponse(answer);
    const { model, stream } = requestSchema.parse(body);
    const context = { model, inputTokens: Math.ceil(text.length / 4) };
    return replyResponse(answer.reply, stream === true, context, signal);
  };

  /**
   * Answers the requests to Claude made through the global `fetch`, the others going out as usual,
   * until the returned function restores it. The SDK client takes `globalThis.fetch` when it is
   * constructed, not at each request: install the fake before creating the client.
   */
  install(): () => void {
    const realFetch = globalThis.fetch;
    globalThis.fetch = (input, init) =>
      urlOf(input).hostname === ANTHROPIC_HOST ? this.fetch(input, init) : realFetch(input, init);
    return () => {
      globalThis.fetch = realFetch;
    };
  }
}
