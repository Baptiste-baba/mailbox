import type { ClaudeDeps } from '@mailbox/ai';
import type { Database } from '@mailbox/db';
import { AppError, type SummaryEvent, summaryEventSchema } from '@mailbox/shared';

/** What making the summaries of a thread takes: it goes to its end, its reader there or not. */
export type SummaryGeneration = {
  claude: ClaudeDeps;
  database: Database;
  subject: string;
  timeZone: string;
  /** Cut when the api stops: what Claude was writing then is lost, and nothing is kept. */
  signal: AbortSignal;
  /** Tells the reader an event; nothing once the reader left. */
  emit: (event: SummaryEvent) => void;
};

/**
 * Tells the reader that a part of the summaries failed for want of Claude, which a later opening
 * tries again; the call logged the failure already. Nothing is told once the api stops, whatever
 * was thrown: the SDK and the waits throw different errors when cut. Any other error is a bug,
 * and goes through.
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
