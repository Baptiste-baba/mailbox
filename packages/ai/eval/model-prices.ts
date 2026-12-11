import type { ClaudeModel } from '../src/prompts/prompt-definition.ts';

/** What a model costs, in dollars per million tokens. */
export type ModelPrice = { input: number; output: number };

/** The day the prices below were read from Anthropic: update both together. */
export const PRICES_DATE = '2026-12-09';

// The prices of the API on PRICES_DATE, for an estimate only: the Console of Anthropic tells what
// was spent. Haiku 5.5 costs more beyond 100 000 tokens of input, which no summary reaches.
export const MODEL_PRICES: Record<ClaudeModel, ModelPrice> = {
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
};

/** Whether a name, given on the command line or by an answer of the API, is a known model. */
export function isClaudeModel(model: string): model is ClaudeModel {
  return Object.hasOwn(MODEL_PRICES, model);
}

/** In dollars, or null for a model without a known price. */
export function costOf(model: string, inputTokens: number, outputTokens: number): number | null {
  if (!isClaudeModel(model)) return null;
  const price = MODEL_PRICES[model];
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
