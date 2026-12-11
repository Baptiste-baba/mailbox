import {
  type ConversationOutcome,
  fitThread,
  type PreparedMessage,
  streamConversationSummary,
} from '@mailbox/ai';
import type { SummaryEvent } from '@mailbox/shared';
import { reportFailure, type SummaryGeneration } from './summary-generation.ts';
import { PROMPT_OF, type StoredSummary, storeSummary, summaryTextOf } from './summary-store.ts';

/** The last event of the summary of a conversation: complete, or missing for good. */
export function conversationEnd({
  summary,
  expectedOfYou,
}: Pick<StoredSummary, 'summary' | 'expectedOfYou'>): SummaryEvent {
  return summary === null
    ? { type: 'conversationMissing' }
    : { type: 'conversation', summary, expectedOfYou, complete: true };
}

// Tells each draft as Claude writes it, and gives the outcome; nothing when the call fails or the
// reader leaves.
async function writeConversation(
  generation: SummaryGeneration,
  messages: PreparedMessage[],
): Promise<ConversationOutcome | undefined> {
  const { subject, timeZone } = generation;
  const input = { subject, timeZone, ...fitThread(messages) };
  try {
    const prompt = PROMPT_OF.conversation;
    const drafts = streamConversationSummary(generation.claude, prompt, input, generation.signal);
    for (let step = await drafts.next(); ; step = await drafts.next()) {
      if (step.done) {
        return step.value;
      }
      generation.emit({ type: 'conversation', ...step.value });
    }
  } catch (error) {
    reportFailure(generation, 'conversation', error);
    return undefined;
  }
}

/**
 * Writes the summary of the conversation as Claude streams it, then keeps it with the last message
 * of the thread: a reply makes it out of date. Gives how many summaries it kept, one or none.
 */
export async function generateConversationSummary(
  generation: SummaryGeneration,
  messages: PreparedMessage[],
  lastMessageId: string,
): Promise<number> {
  const outcome = await writeConversation(generation, messages);
  if (outcome === undefined) {
    return 0;
  }
  const kept = await storeSummary(generation.database, {
    kind: 'conversation',
    messageId: lastMessageId,
    result: outcome,
  });
  // Told even when its last message is gone: the reader saw it being written, and reads it whole.
  generation.emit(conversationEnd(summaryTextOf(outcome)));
  return kept ? 1 : 0;
}
