import { AppError } from '@mailbox/shared';
import {
  type ClaudeDeps,
  type ClaudeModel,
  CONVERSATION_SUMMARY,
  type ConversationSummaryInput,
  fitThread,
  MESSAGE_SUMMARIES,
  messageBatches,
  messageRef,
  type PreparedMessage,
  prepareMailText,
  sendableText,
  streamConversationSummary,
  summarizeMessages,
} from '../src/index.ts';
import { callRecorder } from './call-usage.ts';
import type {
  BatchResult,
  CallFailed,
  ConversationRun,
  MessagesRun,
  ThreadRun,
} from './eval-results.ts';
import type { EvalThread } from './eval-thread.ts';

/** What the evaluation calls Claude with: what the app does, but the log, one per prompt run. */
export type EvalClaude = Omit<ClaudeDeps, 'logger'>;

// The evaluation waits for every answer: only its deadline cuts a call.
const NEVER_CUT = new AbortController().signal;

// A failure that every following call would meet as well ends the evaluation.
const STOPPING_CODES: ReadonlySet<string> = new Set(['AI_KEY_REJECTED', 'AI_CREDIT_EXHAUSTED']);

/** The result of a call, or the code of the app's error when Claude could not answer it. */
async function settled<T>(call: () => Promise<T>): Promise<T | CallFailed> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof AppError && !STOPPING_CODES.has(error.code)) {
      return { outcome: 'failed', code: error.code };
    }
    throw error;
  }
}

function elapsedSince(start: number): number {
  return Math.round(performance.now() - start);
}

// As the api prepares the messages it reads: each body cleaned and bounded.
function preparedMessagesOf(thread: EvalThread): PreparedMessage[] {
  return thread.messages.map((message, position) => ({
    ref: messageRef(position),
    fromName: message.fromName,
    fromSelf: message.fromSelf,
    sentAt: new Date(message.sentAt),
    text: sendableText(prepareMailText({ text: message.text ?? null, html: message.html ?? null })),
  }));
}

async function runConversation(
  claude: EvalClaude,
  model: ClaudeModel,
  input: ConversationSummaryInput,
): Promise<ConversationRun> {
  const recorder = callRecorder();
  const deps = { ...claude, logger: recorder.logger };
  const startedAt = performance.now();
  let firstTextMs: number | null = null;
  const result = await settled(async () => {
    const prompt = { ...CONVERSATION_SUMMARY, model };
    const drafts = streamConversationSummary(deps, prompt, input, NEVER_CUT);
    for (let step = await drafts.next(); ; step = await drafts.next()) {
      if (step.done) return step.value;
      if (step.value.summary !== '') firstTextMs ??= elapsedSince(startedAt);
    }
  });
  return { result, firstTextMs, durationMs: elapsedSince(startedAt), usage: recorder.usage() };
}

async function runMessages(
  claude: EvalClaude,
  model: ClaudeModel,
  thread: Pick<ConversationSummaryInput, 'subject' | 'timeZone'>,
  messages: PreparedMessage[],
): Promise<MessagesRun> {
  const recorder = callRecorder();
  const deps = { ...claude, logger: recorder.logger };
  const prompt = { ...MESSAGE_SUMMARIES, model };
  const startedAt = performance.now();
  const batches: BatchResult[] = [];
  // Every message is summarized, as at the first opening of the thread in the app.
  for (const batch of messageBatches(messages, () => true)) {
    const input = { ...thread, ...batch };
    const result = await settled(() => summarizeMessages(deps, prompt, input, NEVER_CUT));
    batches.push({ refs: batch.messages.map((message) => message.ref), result });
    // As in the app: a failed call stops the batches after it, which would fail alike.
    if (result.outcome === 'failed') break;
  }
  return { result: batches, durationMs: elapsedSince(startedAt), usage: recorder.usage() };
}

/**
 * Runs the two prompts on a thread with a model, as the first opening of the thread in the app
 * does: both at once, and the summaries of the messages only for a thread of several. A key
 * rejected or a credit exhausted ends it with the app's error; any other failure of Claude is a
 * result.
 */
export async function runThread(
  claude: EvalClaude,
  thread: EvalThread,
  model: ClaudeModel,
  timeZone: string,
): Promise<ThreadRun> {
  const messages = preparedMessagesOf(thread);
  const { subject } = thread;
  const [conversation, messagesRun] = await Promise.all([
    runConversation(claude, model, { subject, timeZone, ...fitThread(messages) }),
    messages.length < 2 ? null : runMessages(claude, model, { subject, timeZone }, messages),
  ]);
  return { model, conversation, messages: messagesRun };
}
