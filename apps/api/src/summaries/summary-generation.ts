import type { ClaudeDeps } from '@mailbox/ai';
import type { Database } from '@mailbox/db';
import { AppError, type SummaryEvent, summaryEventSchema } from '@mailbox/shared';

/** What making the summaries of a thread, while the reader waits, takes. */
export type SummaryGeneration = {
  claude: ClaudeDeps;
  database: Database;
  subject: string;
  timeZone: string;
  /** Cut when the reader leaves: what Claude was writing then is lost, and nothing is kept. */
  signal: AbortSignal;
  /** Tells the reader an event. */
  emit: (event: SummaryEvent) => void;
};

/**
 * Tells the reader that a part of the summaries failed for want of Claude, which a later opening
 * tries again. Nothing is told to a reader who left, whatever was thrown: the SDK and the waits
 * throw different errors when cut. Any other error is a bug, and goes through.
 */
export function reportFailure(
  generation: SummaryGeneration,
  part: 'conversation' | 'messages',
  error: unknown,
): void {
  if (generation.signal.aborted) {
    return;
  }
  const code = error instanceof AppError ? error.code : undefined;
  // The schema of the event knows the codes a failure of Claude comes with.
  const failed = summaryEventSchema.safeParse({ type: 'failed', part, code });
  if (!failed.success) {
    throw error;
  }
  generation.emit(failed.data);
}
