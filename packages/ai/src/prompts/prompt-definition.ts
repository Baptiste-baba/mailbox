export type ClaudeModel = 'claude-opus-5-5' | 'claude-sonnet-5-5' | 'claude-haiku-5-5';

/** What a prompt file declares about itself: the cache of its results is keyed on `model` and `version`. */
export interface PromptDefinition {
  name: 'conversation-summary' | 'message-summaries';
  /** Raised at every change of the prompt, so that results made by an older one are not reused. */
  version: number;
  model: ClaudeModel;
  effort: 'low' | 'medium' | 'high';
  maxTokens: number;
}
