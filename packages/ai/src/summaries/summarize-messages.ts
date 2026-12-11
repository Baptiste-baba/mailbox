import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type {
  BetaMessage,
  MessageCreateParamsNonStreaming,
} from '@anthropic-ai/sdk/resources/beta/messages';
import { callFailure, callSignal } from '../claude/call-deadline.ts';
import type { ClaudeDeps } from '../claude/claude-deps.ts';
import { type CallEnd, claudeCallRecord, logClaudeCall } from '../claude/log-claude-call.ts';
import { messageParams } from '../claude/message-params.ts';
import {
  type MessageSummariesInput,
  messageSummariesRequest,
  messageSummariesSchema,
  readMessageSummaries,
} from '../prompts/message-summaries.ts';
import type { PromptDefinition } from '../prompts/prompt-definition.ts';

export type MessagesOutcome =
  | { outcome: 'summarized'; summaries: Map<string, string> }
  | { outcome: 'refused' | 'invalid_output' };

// The JSON schema that Claude's answer follows, made once from the schema that checks it.
const OUTPUT_FORMAT = betaZodOutputFormat(messageSummariesSchema);

function textOf(answer: BetaMessage): string {
  return answer.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
}

function outcomeOf(answer: BetaMessage, refs: string[]): MessagesOutcome {
  if (answer.stop_reason === 'refusal') return { outcome: 'refused' };
  const summaries =
    answer.stop_reason === 'end_turn' ? readMessageSummaries(textOf(answer), refs) : undefined;
  return summaries === undefined
    ? { outcome: 'invalid_output' }
    : { outcome: 'summarized', summaries };
}

/** A call for a batch: the prompt it is made for, its parameters, the refs of its messages. */
type BatchCall = {
  prompt: PromptDefinition;
  params: MessageCreateParamsNonStreaming;
  refs: string[];
};

async function summarizeOnce(
  deps: ClaudeDeps,
  { prompt, params, refs }: BatchCall,
  caller: AbortSignal,
): Promise<MessagesOutcome> {
  const startedAt = performance.now();
  const call = callSignal(caller, deps.callDeadlineMs);
  let answer: BetaMessage | undefined;
  let end: CallEnd = { outcome: 'failed' };
  try {
    answer = await deps.claude.beta.messages.create(params, { signal: call.signal });
    const result = outcomeOf(answer, refs);
    end = { outcome: result.outcome };
    return result;
  } catch (error) {
    const failure = callFailure(error, call);
    end = failure.end;
    throw failure.error;
  } finally {
    logClaudeCall(deps.logger, claudeCallRecord(prompt, answer, startedAt, end));
  }
}

/**
 * Summarizes a batch of messages of a thread in one call, on the model and effort `prompt` (the
 * `MESSAGE_SUMMARIES` definition) gives, asking once more on an invalid answer. A failed call, or
 * one that outlives `deps.callDeadlineMs`, throws the error of the app; a call cut by `signal`
 * throws an abort error, which is no failure.
 */
export async function summarizeMessages(
  deps: ClaudeDeps,
  prompt: PromptDefinition,
  input: MessageSummariesInput,
  signal: AbortSignal,
): Promise<MessagesOutcome> {
  const params = messageParams(prompt, messageSummariesRequest(input), OUTPUT_FORMAT);
  const call = { prompt, params, refs: input.messages.map((message) => message.ref) };
  const attempt = () => deps.limiter.run(signal, () => summarizeOnce(deps, call, signal));
  const first = await attempt();
  return first.outcome === 'invalid_output' ? attempt() : first;
}
