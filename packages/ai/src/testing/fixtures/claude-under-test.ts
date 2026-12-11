import Anthropic from '@anthropic-ai/sdk';
import { pino } from 'pino';
import { CLAUDE_CALL_DEADLINE_MS } from '../../claude/call-deadline.ts';
import { CallLimiter, MAX_CONCURRENT_CLAUDE_CALLS } from '../../claude/call-limiter.ts';
import type { ClaudeDeps } from '../../claude/claude-deps.ts';
import { FakeClaude } from '../fake-claude.ts';

/** A client that reaches the fake Claude. Without retries, a failure scripted once is met once. */
export function testClient(fake: FakeClaude): Anthropic {
  return new Anthropic({ apiKey: 'test-key', fetch: fake.fetch, maxRetries: 0 });
}

/** What a summary needs, with Claude answered by the fake and every log line kept. */
export function claudeUnderTest(): { fake: FakeClaude; deps: ClaudeDeps; logLines: string[] } {
  const fake = new FakeClaude();
  const logLines: string[] = [];
  const deps: ClaudeDeps = {
    claude: testClient(fake),
    limiter: new CallLimiter(MAX_CONCURRENT_CLAUDE_CALLS),
    logger: pino({}, { write: (line: string) => void logLines.push(line) }),
    callDeadlineMs: CLAUDE_CALL_DEADLINE_MS,
  };
  return { fake, deps, logLines };
}
