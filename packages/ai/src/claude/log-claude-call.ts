import { APIError } from '@anthropic-ai/sdk';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages';
import type { Logger } from 'pino';
import type { PromptDefinition } from '../prompts/prompt-definition.ts';

export type CallOutcome = 'summarized' | 'refused' | 'invalid_output' | 'aborted' | 'failed';

/**
 * Why a call failed, enough to tell an overload from a bug of the app: never the message of the
 * error, which may quote the request.
 */
export type CallFailure = {
  /** The class of the error, such as `RateLimitError`, or `deadline` for a call cut by its deadline. */
  error: string;
  status: number | null;
  /** The type of error the API gave, such as `overloaded_error`, and its code when it has one. */
  type: string | null;
  errorCode: string | null;
};

/** How a call ended, and why when it failed. */
export type CallEnd = { outcome: CallOutcome; failure?: CallFailure };

/** What the log keeps of a call: never anything of the mail nor of the answer. */
export type ClaudeCallRecord = {
  prompt: PromptDefinition['name'];
  version: number;
  model: string;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
} & CallEnd;

/** The message of the log line of each call, which whoever reads the log finds them by. */
export const CLAUDE_CALL_MESSAGE = 'Claude call';

export function logClaudeCall(logger: Logger, record: ClaudeCallRecord): void {
  logger.info(record, CLAUDE_CALL_MESSAGE);
}

/** What the log keeps of the error a call failed with. */
export function callFailureOf(error: unknown): CallFailure {
  const name = error instanceof Error ? error.constructor.name : typeof error;
  if (!(error instanceof APIError)) {
    return { error: name, status: null, type: null, errorCode: null };
  }
  return {
    error: name,
    status: error.status ?? null,
    type: error.type,
    errorCode: error.errorCode,
  };
}

/**
 * The record of a call that started at `startedAt` (from `performance.now()`). `answer` is what
 * Claude sent back, even in part, if anything: it names the model that served it, maybe a fallback.
 */
export function claudeCallRecord(
  prompt: PromptDefinition,
  answer: BetaMessage | undefined,
  startedAt: number,
  end: CallEnd,
): ClaudeCallRecord {
  return {
    prompt: prompt.name,
    version: prompt.version,
    model: answer?.model ?? prompt.model,
    inputTokens: answer?.usage.input_tokens ?? 0,
    outputTokens: answer?.usage.output_tokens ?? 0,
    durationMs: Math.round(performance.now() - startedAt),
    ...end,
  };
}
