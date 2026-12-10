import type { MessageCreateParamsNonStreaming } from '@anthropic-ai/sdk/resources/beta/messages';
import type { ClaudeModel } from '../prompts/prompt-definition.ts';

// Opus 5.5 and Sonnet 5.5 can decline a mail (a phishing attempt, say): Anthropic then runs the same
// request on another model within the same call, at that model's rates, instead of leaving the mail
// without a summary. Haiku 5.5 has no such fallback.
const MODELS_WITH_FALLBACK: ReadonlySet<ClaudeModel> = new Set([
  'claude-opus-5-5',
  'claude-sonnet-5-5',
]);

/** The parameters that let Anthropic retry a declined request on another model, when it can. */
export function refusalFallback(
  model: ClaudeModel,
): Pick<MessageCreateParamsNonStreaming, 'betas' | 'fallbacks'> {
  if (!MODELS_WITH_FALLBACK.has(model)) return {};
  return { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' };
}
