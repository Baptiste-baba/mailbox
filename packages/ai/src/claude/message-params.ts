import type {
  BetaJSONOutputFormat,
  MessageCreateParamsNonStreaming,
} from '@anthropic-ai/sdk/resources/beta/messages';
import type { PromptDefinition, PromptRequest } from '../prompts/prompt-definition.ts';
import { refusalFallback } from './refusal-fallback.ts';

/**
 * The parameters of a call for a prompt, answered whole, or streamed when given to `stream()`.
 * No tool, ever: whatever a mail says, Claude has nothing to act with. No `thinking`, sampling
 * parameter nor prefill either, which these models refuse: the effort of the prompt sets how much
 * Claude thinks.
 */
export function messageParams(
  prompt: PromptDefinition,
  request: PromptRequest,
  format?: BetaJSONOutputFormat,
): MessageCreateParamsNonStreaming {
  return {
    model: prompt.model,
    max_tokens: prompt.maxTokens,
    system: request.system,
    messages: request.messages,
    output_config:
      format === undefined ? { effort: prompt.effort } : { effort: prompt.effort, format },
    ...refusalFallback(prompt.model),
  };
}
