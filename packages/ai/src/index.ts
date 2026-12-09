export {
  BATCH_TEXT_LIMIT,
  type FittedMessage,
  fitThread,
  MESSAGE_TEXT_LIMIT,
  type PreparedMessage,
  splitIntoBatches,
  THREAD_TEXT_LIMIT,
} from './mail-text/fit-thread.ts';
export { prepareMailText } from './mail-text/prepare-mail-text.ts';
export type { ClaudeModel, PromptDefinition } from './prompts/prompt-definition.ts';
