import { type Logger, pino } from 'pino';
import * as z from 'zod';
import { CLAUDE_CALL_MESSAGE, type ClaudeCallRecord } from '../src/claude/log-claude-call.ts';
import type { PromptUsage } from './eval-results.ts';
import { costOf } from './model-prices.ts';

type CallLine = Pick<ClaudeCallRecord, 'model' | 'inputTokens' | 'outputTokens'>;

// What the evaluation reads of the line the app logs for each call to Claude: the model that
// answered and the tokens it took, exactly as the app records them. A renamed or retyped field of
// the record fails the build here.
const callLineSchema = z.object({
  msg: z.literal(CLAUDE_CALL_MESSAGE),
  model: z.string(),
  inputTokens: z.number(),
  outputTokens: z.number(),
}) satisfies z.ZodType<CallLine & { msg: string }>;

function total(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}

function usageOf(lines: CallLine[]): PromptUsage {
  const costs = lines.map((line) => costOf(line.model, line.inputTokens, line.outputTokens));
  return {
    calls: lines.length,
    inputTokens: total(lines.map((line) => line.inputTokens)),
    outputTokens: total(lines.map((line) => line.outputTokens)),
    servedBy: [...new Set(lines.map((line) => line.model))],
    costUsd: costs.every((cost) => cost !== null) ? total(costs) : null,
  };
}

/**
 * A log for the calls of one prompt on one thread, and what they used so far: a log of its own, so
 * that the calls of a prompt are never counted with those of the other, made at the same time.
 * Writing to it never throws, as it runs at the end of each call: a line that is not the record of
 * a call is left aside.
 */
export function callRecorder(): { logger: Logger; usage: () => PromptUsage } {
  const lines: CallLine[] = [];
  const write = (line: string) => {
    const call = callLineSchema.safeParse(JSON.parse(line));
    if (call.success) lines.push(call.data);
  };
  return { logger: pino({}, { write }), usage: () => usageOf(lines) };
}
