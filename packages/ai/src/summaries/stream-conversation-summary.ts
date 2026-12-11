import type { BetaMessageStream } from '@anthropic-ai/sdk/lib/BetaMessageStream';
import type {
  BetaMessage,
  MessageCreateParamsNonStreaming,
} from '@anthropic-ai/sdk/resources/beta/messages';
import { callFailure, callSignal } from '../claude/call-deadline.ts';
import type { ClaudeDeps } from '../claude/claude-deps.ts';
import { type CallEnd, claudeCallRecord, logClaudeCall } from '../claude/log-claude-call.ts';
import { messageParams } from '../claude/message-params.ts';
import {
  type ConversationDraft,
  type ConversationSummaryInput,
  conversationSummaryRequest,
  conversationSummarySchema,
  readConversationSummary,
} from '../prompts/conversation-summary.ts';
import type { PromptDefinition } from '../prompts/prompt-definition.ts';

export type ConversationOutcome =
  | { outcome: 'summarized'; summary: string; expectedOfYou: string | null }
  | { outcome: 'refused' | 'invalid_output' };

const NOTHING_WRITTEN: ConversationDraft = { summary: '', expectedOfYou: null, complete: false };

function outcomeOf(answer: BetaMessage, text: string): ConversationOutcome {
  if (answer.stop_reason === 'refusal') return { outcome: 'refused' };
  const read = readConversationSummary(text);
  const valid = conversationSummarySchema.safeParse(read);
  if (answer.stop_reason !== 'end_turn' || !read.complete || !valid.success) {
    return { outcome: 'invalid_output' };
  }
  return { outcome: 'summarized', ...valid.data };
}

// A draft at each piece of text that changes what the reader sees. No draft is complete: only the
// end of the answer tells whether Claude had more to write.
async function* draftsOf(stream: BetaMessageStream): AsyncGenerator<ConversationDraft, string> {
  let text = '';
  let shown = NOTHING_WRITTEN;
  for await (const event of stream) {
    if (event.type !== 'content_block_delta' || event.delta.type !== 'text_delta') continue;
    text += event.delta.text;
    const draft = { ...readConversationSummary(text), complete: false };
    if (draft.summary === shown.summary && draft.expectedOfYou === shown.expectedOfYou) continue;
    shown = draft;
    yield draft;
  }
  return text;
}

async function* streamOnce(
  deps: ClaudeDeps,
  prompt: PromptDefinition,
  params: MessageCreateParamsNonStreaming,
  caller: AbortSignal,
): AsyncGenerator<ConversationDraft, ConversationOutcome> {
  const startedAt = performance.now();
  const call = callSignal(caller, deps.callDeadlineMs);
  const stream = deps.claude.beta.messages.stream(params, { signal: call.signal });
  let answer: BetaMessage | undefined;
  // Stays so when the caller cuts the call, or stops reading the drafts before the end, which cuts
  // it too.
  let end: CallEnd = { outcome: 'aborted' };
  try {
    const text = yield* draftsOf(stream);
    answer = await stream.finalMessage();
    const result = outcomeOf(answer, text);
    end = { outcome: result.outcome };
    return result;
  } catch (error) {
    const failure = callFailure(error, call);
    end = failure.end;
    throw failure.error;
  } finally {
    const served = answer ?? stream.currentMessage;
    logClaudeCall(deps.logger, claudeCallRecord(prompt, served, startedAt, end));
  }
}

/**
 * Writes the summary of a conversation as Claude streams it, on the model and effort `prompt` (the
 * `CONVERSATION_SUMMARY` definition) gives: a draft at each advance of the text, then the outcome.
 * An invalid answer is asked for once more, the text starting again from nothing.
 * A failed call, or one that outlives `deps.callDeadlineMs`, throws the error of the app; a call
 * cut by `signal` throws an abort error, which is no failure.
 */
export async function* streamConversationSummary(
  deps: ClaudeDeps,
  prompt: PromptDefinition,
  input: ConversationSummaryInput,
  signal: AbortSignal,
): AsyncGenerator<ConversationDraft, ConversationOutcome> {
  const params = messageParams(prompt, conversationSummaryRequest(input));
  const attempt = () => deps.limiter.stream(signal, () => streamOnce(deps, prompt, params, signal));
  const first = yield* attempt();
  if (first.outcome !== 'invalid_output') return first;
  yield NOTHING_WRITTEN;
  return yield* attempt();
}
