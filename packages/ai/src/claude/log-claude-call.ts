import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages';
import type { Logger } from 'pino';
import type { PromptDefinition } from '../prompts/prompt-definition.ts';

export type CallOutcome = 'summarized' | 'refused' | 'invalid_output' | 'aborted' | 'failed';

/** What the log keeps of a call: never anything of the mail nor of the answer. */
export type ClaudeCallRecord = {
  prompt: PromptDefinition['name'];
  version: number;
  model: string;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  outcome: CallOutcome;
};

export function logClaudeCall(logger: Logger, record: ClaudeCallRecord): void {
  logger.info(record, 'Claude call');
}

/**
 * The record of a call that started at `startedAt` (from `performance.now()`). `answer` is what
 * Claude sent back, even in part, if anything: it names the model that served it, maybe a fallback.
 */
export function claudeCallRecord(
  prompt: PromptDefinition,
  answer: BetaMessage | undefined,
  startedAt: number,
  outcome: CallOutcome,
): ClaudeCallRecord {
  return {
    prompt: prompt.name,
    version: prompt.version,
    model: answer?.model ?? prompt.model,
    inputTokens: answer?.usage.input_tokens ?? 0,
    outputTokens: answer?.usage.output_tokens ?? 0,
    durationMs: Math.round(performance.now() - startedAt),
    outcome,
  };
}
