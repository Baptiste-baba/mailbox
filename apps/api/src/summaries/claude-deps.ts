import {
  CallLimiter,
  CLAUDE_CALL_DEADLINE_MS,
  type ClaudeDeps,
  createClaude,
  MAX_CONCURRENT_CLAUDE_CALLS,
} from '@mailbox/ai';
import type { Logger } from 'pino';

/** Injects what calling Claude takes, a `ClaudeDeps`, or undefined when the instance has no key. */
export const CLAUDE_DEPS = Symbol('CLAUDE_DEPS');

/**
 * One client and one limiter for the whole api: the limit of calls at once holds across every
 * thread opened, whoever opens it.
 */
export function createClaudeDeps(
  apiKey: string | undefined,
  logger: Logger,
): ClaudeDeps | undefined {
  if (apiKey === undefined) {
    return undefined;
  }
  return {
    claude: createClaude(apiKey),
    limiter: new CallLimiter(MAX_CONCURRENT_CLAUDE_CALLS),
    logger,
    callDeadlineMs: CLAUDE_CALL_DEADLINE_MS,
  };
}
