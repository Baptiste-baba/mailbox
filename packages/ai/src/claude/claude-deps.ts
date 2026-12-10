import type Anthropic from '@anthropic-ai/sdk';
import type { Logger } from 'pino';
import type { CallLimiter } from './call-limiter.ts';

/**
 * What a call to Claude needs: the client, the limiter shared by the whole service, its log, and
 * how long a call may last at most (`CLAUDE_CALL_DEADLINE_MS`).
 */
export type ClaudeDeps = {
  claude: Anthropic;
  limiter: CallLimiter;
  logger: Logger;
  callDeadlineMs: number;
};
