import type { ClaudeModel } from '../src/prompts/prompt-definition.ts';
import type { ConversationOutcome } from '../src/summaries/stream-conversation-summary.ts';
import type { MessagesOutcome } from '../src/summaries/summarize-messages.ts';

/** A call that failed for want of Claude (overload, network, time-out): the code of its error. */
export type CallFailed = { outcome: 'failed'; code: string };

export type ConversationResult = ConversationOutcome | CallFailed;

/** The messages one call summarized, and what it gave. */
export type BatchResult = { refs: string[]; result: MessagesOutcome | CallFailed };

/** What the calls of a prompt on a thread used. */
export type PromptUsage = {
  calls: number;
  inputTokens: number;
  /** Thinking included. */
  outputTokens: number;
  /** The models that answered: another than the one asked for when it declined and fell back. */
  servedBy: string[];
  /** In dollars, null when a model that answered has no known price. */
  costUsd: number | null;
};

export type ConversationRun = {
  result: ConversationResult;
  usage: PromptUsage;
  /** From the start of the call to the first words shown, null when none were. */
  firstTextMs: number | null;
  durationMs: number;
};

export type MessagesRun = { result: BatchResult[]; usage: PromptUsage; durationMs: number };

/** The two prompts run on a thread with a model; a mail alone has no summaries of messages. */
export type ThreadRun = {
  model: ClaudeModel;
  conversation: ConversationRun;
  messages: MessagesRun | null;
};
