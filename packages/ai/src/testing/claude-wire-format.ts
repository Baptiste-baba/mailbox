/** What Claude writes for one request, and how it stops. */
export type ScriptedReply = {
  chunks: string[];
  stopReason: 'end_turn' | 'max_tokens' | 'refusal';
  /** Keeps writing after the chunks, until the request is cut. */
  stalls: boolean;
};

/** The model asked for, which signs the answer, and the size of the request. */
export type ReplyContext = { model: string; inputTokens: number };

// The thinking of these models comes back empty, with only its signature.
const THINKING_BLOCK = { type: 'thinking', thinking: '', signature: 'fake-signature' };
const REFUSAL_DETAILS = { type: 'refusal', category: null, explanation: null };

function outputTokens(reply: ScriptedReply): number {
  return Math.ceil(reply.chunks.join('').length / 4);
}

function message(context: ReplyContext, content: object[], stop: ScriptedReply | null) {
  return {
    id: 'msg_fake',
    type: 'message',
    role: 'assistant',
    model: context.model,
    content,
    stop_reason: stop?.stopReason ?? null,
    stop_sequence: null,
    stop_details: stop?.stopReason === 'refusal' ? REFUSAL_DETAILS : null,
    container: null,
    context_management: null,
    usage: {
      input_tokens: context.inputTokens,
      output_tokens: stop === null ? 1 : outputTokens(stop),
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    },
  };
}

/** The whole answer to a request that is not streamed. */
export function messageBody(reply: ScriptedReply, context: ReplyContext): object {
  const text = reply.chunks.join('');
  const content = text === '' ? [] : [THINKING_BLOCK, { type: 'text', text, citations: null }];
  return message(context, content, reply);
}

function event(type: string, data: object): string {
  return `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
}

function contentEvents(reply: ScriptedReply): string[] {
  if (reply.chunks.length === 0) return [];
  const events = [
    event('content_block_start', { index: 0, content_block: { ...THINKING_BLOCK, signature: '' } }),
    event('content_block_delta', {
      index: 0,
      delta: { type: 'signature_delta', signature: THINKING_BLOCK.signature },
    }),
    event('content_block_stop', { index: 0 }),
    event('content_block_start', { index: 1, content_block: { type: 'text', text: '' } }),
    ...reply.chunks.map((text) =>
      event('content_block_delta', { index: 1, delta: { type: 'text_delta', text } }),
    ),
  ];
  return reply.stalls ? events : [...events, event('content_block_stop', { index: 1 })];
}

/** The server-sent events of a streamed answer, up to where Claude stops or stalls. */
export function streamEvents(reply: ScriptedReply, context: ReplyContext): string[] {
  const events = [
    event('message_start', { message: message(context, [], null) }),
    ...contentEvents(reply),
  ];
  if (reply.stalls) return events;
  const { stop_reason, stop_details } = message(context, [], reply);
  return [
    ...events,
    event('message_delta', {
      delta: { stop_reason, stop_sequence: null, stop_details },
      usage: { output_tokens: outputTokens(reply) },
    }),
    event('message_stop', {}),
  ];
}

/** The body of an error of the API. */
export function errorBody(type: string, errorCode: string | undefined): object {
  const details = errorCode === undefined ? {} : { details: { error_code: errorCode } };
  return {
    type: 'error',
    error: { type, message: 'Answered by the fake Claude', ...details },
    request_id: 'req_fake',
  };
}
