import { AppError } from '@mailbox/shared';
import type { CallOutcome } from './log-claude-call.ts';
import { toAiError } from './to-ai-error.ts';

// The whole of a call, retries and stream included: one still running after this long holds a
// place of the limiter for nothing. It is cut, frees that place, and the summary is unavailable.
export const CLAUDE_CALL_DEADLINE_MS = 90_000;

/** The signals of one call: the caller's, the deadline's, and the one cut by either. */
export type CallSignal = { caller: AbortSignal; deadline: AbortSignal; signal: AbortSignal };

export function callSignal(caller: AbortSignal, deadlineMs: number): CallSignal {
  const deadline = AbortSignal.timeout(deadlineMs);
  return { caller, deadline, signal: AbortSignal.any([caller, deadline]) };
}

/**
 * What a call that threw `error` logs and throws in turn. A caller that left is no failure: its
 * abort goes through. A call cut by its deadline is Claude not answering in time.
 */
export function callFailure(
  error: unknown,
  call: CallSignal,
): { outcome: Extract<CallOutcome, 'aborted' | 'failed'>; error: unknown } {
  if (call.caller.aborted) return { outcome: 'aborted', error };
  if (call.deadline.aborted) {
    const late = new AppError('AI_UNAVAILABLE', 'Claude did not answer in time', { cause: error });
    return { outcome: 'failed', error: late };
  }
  return { outcome: 'failed', error: toAiError(error) ?? error };
}
