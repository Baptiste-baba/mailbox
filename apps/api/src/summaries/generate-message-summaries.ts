import {
  type FittedMessage,
  fitThread,
  MESSAGE_TEXT_LIMIT,
  type MessagesOutcome,
  type PreparedMessage,
  splitIntoBatches,
  summarizeMessages,
} from '@mailbox/ai';
import { reportFailure, type SummaryGeneration } from './summary-generation.ts';
import { type SummaryResult, storeSummary, summaryTextOf } from './summary-store.ts';

/** The messages of a thread, and those of them that have no summary yet. */
export type MessagesToSummarize = {
  /** Every message of the thread, in its order: the one before a batch helps understand it. */
  messages: PreparedMessage[];
  idOfRef: (ref: string) => string;
  missingIds: ReadonlySet<string>;
};

// What a batch leaves to each of its messages: its summary, or the reason none of them has one.
function batchResults(batch: FittedMessage[], outcome: MessagesOutcome): [string, SummaryResult][] {
  if (outcome.outcome !== 'summarized') {
    const result = { outcome: outcome.outcome };
    return batch.map((message) => [message.ref, result]);
  }
  return [...outcome.summaries].map(([ref, summary]) => [
    ref,
    { outcome: 'summarized', summary, expectedOfYou: null },
  ]);
}

// Summarizes a batch, keeps and tells its summaries: how many were kept, or undefined when the call
// failed or the reader left.
async function summarizeBatch(
  generation: SummaryGeneration,
  idOfRef: (ref: string) => string,
  batch: { messages: FittedMessage[]; context: FittedMessage | null },
): Promise<number | undefined> {
  const { subject, timeZone } = generation;
  let outcome: MessagesOutcome;
  try {
    const input = { subject, timeZone, ...batch };
    outcome = await summarizeMessages(generation.claude, input, generation.signal);
  } catch (error) {
    reportFailure(generation, 'messages', error);
    return undefined;
  }
  const results = batchResults(batch.messages, outcome).map(([ref, result]) => ({
    messageId: idOfRef(ref),
    result,
  }));
  let kept = 0;
  for (const { messageId, result } of results) {
    if (await storeSummary(generation.database, { kind: 'message', messageId, result })) {
      kept++;
    }
  }
  const summaries = results.map(({ messageId, result }) => ({
    messageId,
    summary: summaryTextOf(result).summary,
  }));
  generation.emit({ type: 'messages', summaries });
  return kept;
}

/**
 * Summarizes the messages that have none yet, a batch per call, one call after another: each batch
 * is kept and told as it comes. A failed call stops the batches after it, which would fail alike.
 * Gives how many summaries it kept.
 */
export async function generateMessageSummaries(
  generation: SummaryGeneration,
  { messages, idOfRef, missingIds }: MessagesToSummarize,
): Promise<number> {
  // Each message is bounded on its own: a batch holds as many as its limit allows.
  const unbounded = { message: MESSAGE_TEXT_LIMIT, thread: Number.POSITIVE_INFINITY };
  const fitted = fitThread(messages, unbounded).messages;
  const missing = fitted.filter((message) => missingIds.has(idOfRef(message.ref)));
  let kept = 0;
  for (const batch of splitIntoBatches(missing)) {
    const first = fitted.findIndex((message) => message.ref === batch[0]?.ref);
    const context = fitted[first - 1] ?? null;
    const made = await summarizeBatch(generation, idOfRef, { messages: batch, context });
    if (made === undefined) {
      return kept;
    }
    kept += made;
  }
  return kept;
}
