import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { type ClaudeCallRecord, logClaudeCall } from './log-claude-call.ts';

describe('logClaudeCall', () => {
  it('writes one info line holding exactly the fields of the call', () => {
    const lines: string[] = [];
    const logger = pino({}, { write: (line: string) => void lines.push(line) });
    const record: ClaudeCallRecord = {
      prompt: 'conversation-summary',
      version: 1,
      model: 'claude-opus-5-5',
      inputTokens: 1200,
      outputTokens: 80,
      durationMs: 2300,
      outcome: 'summarized',
    };

    logClaudeCall(logger, record);

    expect(lines).toHaveLength(1);
    const { level, time, pid, hostname, msg, ...fields } = JSON.parse(lines[0] ?? '{}');
    expect(level).toBe(30);
    expect(fields).toEqual(record);
  });
});
