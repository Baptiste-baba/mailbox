import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type {
  BetaMessage,
  MessageCreateParamsNonStreaming,
} from '@anthropic-ai/sdk/resources/beta/messages';
import { callFailure, callSignal } from '../claude/call-deadline.ts';
import type { ClaudeDeps } from '../claude/claude-deps.ts';
import { type CallOutcome, claudeCallRecord, logClaudeCall } from '../claude/log-claude-call.ts';
import { messageParams } from '../claude/message-params.ts';
import {
  MESSAGE_SUMMARIES,
  type MessageSummariesInput,
  messageSummariesRequest,
  messageSummariesSchema,
  readMessageSummaries,
} from '../prompts/message-summaries.ts';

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

async function summarizeOnce(
  deps: ClaudeDeps,
  params: MessageCreateParamsNonStreaming,
  refs: string[],
  caller: AbortSignal,
): Promise<MessagesOutcome> {
  const startedAt = performance.now();
  const call = callSignal(caller, deps.callDeadlineMs);
  let answer: BetaMessage | undefined;
  let outcome: CallOutcome = 'failed';
  try {
    answer = await deps.claude.beta.messages.create(params, { signal: call.signal });
    const result = outcomeOf(answer, refs);
    outcome = result.outcome;
    return result;
  } catch (error) {
    const failure = callFailure(error, call);
    outcome = failure.outcome;
    throw failure.error;
  } finally {
    logClaudeCall(deps.logger, claudeCallRecord(MESSAGE_SUMMARIES, answer, startedAt, outcome));
  }
}

/**
 * Summarizes a batch of messages of a thread in one call, asking once more on an invalid answer.
 * A failed call, or one that outlives `deps.callDeadlineMs`, throws the error of the app; a call
 * cut by `signal` throws an abort error, which is no failure.
 */
export async function summarizeMessages(
  deps: ClaudeDeps,
  input: MessageSummariesInput,
  signal: AbortSignal,
): Promise<MessagesOutcome> {
  const params = messageParams(MESSAGE_SUMMARIES, messageSummariesRequest(input), OUTPUT_FORMAT);
  const refs = input.messages.map((message) => message.ref);
  const attempt = () => deps.limiter.run(signal, () => summarizeOnce(deps, params, refs, signal));
  const first = await attempt();
  return first.outcome === 'invalid_output' ? attempt() : first;
}
