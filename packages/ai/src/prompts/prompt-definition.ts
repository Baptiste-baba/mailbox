import type { BetaMessageParam } from '@anthropic-ai/sdk/resources/beta/messages';

export type ClaudeModel = 'claude-opus-5-5' | 'claude-sonnet-5-5' | 'claude-haiku-5-5';

/** What a prompt file declares about itself: the cache of its results is keyed on `model` and `version`. */
export interface PromptDefinition {
  name: 'conversation-summary' | 'message-summaries';
  /** Raised at every change of the prompt, so that results made by an older one are not reused. */
  version: number;
  model: ClaudeModel;
  /** How much Claude thinks before it answers, and so how long the reader waits. */
  effort: 'low' | 'medium' | 'high';
  /** Counts the thinking as well as the answer. */
  maxTokens: number;
}

/** What a prompt file makes of its input: the instructions, then the mail as data. */
export type PromptRequest = { system: string; messages: BetaMessageParam[] };
