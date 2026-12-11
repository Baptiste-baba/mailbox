import { CONVERSATION_SUMMARY, MESSAGE_SUMMARIES, type PromptDefinition } from '@mailbox/ai';
import { aiSummary, type Database, message, type Transaction } from '@mailbox/db';
import { and, DrizzleQueryError, eq, inArray, ne, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

type SummaryKind = (typeof aiSummary.$inferSelect)['kind'];

/** A summary kept: its text, null when the message or the conversation has none to come. */
export type StoredSummary = Pick<
  typeof aiSummary.$inferSelect,
  'kind' | 'messageId' | 'summary' | 'expectedOfYou'
>;

/** A complete answer of Claude, worth keeping: a summary, or the reason there will be none. */
export type SummaryResult =
  | { outcome: 'summarized'; summary: string; expectedOfYou: string | null }
  | { outcome: 'refused' | 'invalid_output' };

/** What a kept summary tells: its text, or null for none. */
export function summaryTextOf(
  result: SummaryResult,
): Pick<StoredSummary, 'summary' | 'expectedOfYou'> {
  return result.outcome === 'summarized'
    ? { summary: result.summary, expectedOfYou: result.expectedOfYou }
    : { summary: null, expectedOfYou: null };
}

/**
 * The prompt that makes each kind of summary, and that it is kept under: its model and version are
 * part of the key of what is kept, so that a new model or a new version of the prompt makes the
 * summaries again.
 */
export const PROMPT_OF: Record<SummaryKind, PromptDefinition> = {
  conversation: CONVERSATION_SUMMARY,
  message: MESSAGE_SUMMARIES,
};

function madeByCurrentPrompt(kind: SummaryKind): SQL | undefined {
  const prompt = PROMPT_OF[kind];
  return and(
    eq(aiSummary.kind, kind),
    eq(aiSummary.model, prompt.model),
    eq(aiSummary.promptVersion, prompt.version),
  );
}

/** The summaries kept for these messages, those the current model and prompts made only. */
export function findStoredSummaries(
  database: Database,
  messageIds: string[],
): Promise<StoredSummary[]> {
  return database
    .select({
      kind: aiSummary.kind,
      messageId: aiSummary.messageId,
      summary: aiSummary.summary,
      expectedOfYou: aiSummary.expectedOfYou,
    })
    .from(aiSummary)
    .where(
      and(
        inArray(aiSummary.messageId, messageIds),
        or(madeByCurrentPrompt('conversation'), madeByCurrentPrompt('message')),
      ),
    );
}

// The messages of the thread of this one that come before it, in the order of the thread.
function earlierMessagesOf(transaction: Transaction, messageId: string) {
  const stored = alias(message, 'stored');
  return transaction
    .select({ id: message.id })
    .from(message)
    .innerJoin(stored, eq(stored.id, messageId))
    .where(
      and(
        eq(message.threadId, stored.threadId),
        sql`(${message.sentAt}, ${message.id}) < (${stored.sentAt}, ${stored.id})`,
      ),
    );
}

// What a new summary replaces: the one an older model or prompt made of the same message and, for
// a conversation, those kept with earlier last messages of its thread, out of date since. One kept
// with a later message, by another device after a reply came, is newer and stays.
function replacedBy(transaction: Transaction, kind: SummaryKind, messageId: string) {
  const prompt = PROMPT_OF[kind];
  const madeBefore = and(
    eq(aiSummary.kind, kind),
    eq(aiSummary.messageId, messageId),
    or(ne(aiSummary.model, prompt.model), ne(aiSummary.promptVersion, prompt.version)),
  );
  if (kind === 'message') {
    return madeBefore;
  }
  return or(
    madeBefore,
    and(
      eq(aiSummary.kind, 'conversation'),
      inArray(aiSummary.messageId, earlierMessagesOf(transaction, messageId)),
    ),
  );
}

// The one foreign key of the table is the message summarized: one violated names a message the
// synchronisation removed while Claude was writing about it.
function isMessageGone(error: unknown): boolean {
  const cause = error instanceof DrizzleQueryError ? error.cause : undefined;
  return cause instanceof Error && 'code' in cause && cause.code === '23503';
}

/**
 * Keeps a summary, made by the current prompt of its kind, in place of those it makes out of date.
 * Gives false when there is nothing left to keep it with: its message was removed meanwhile.
 */
export async function storeSummary(
  database: Database,
  { kind, messageId, result }: { kind: SummaryKind; messageId: string; result: SummaryResult },
): Promise<boolean> {
  const prompt = PROMPT_OF[kind];
  try {
    await database.transaction(async (transaction) => {
      await transaction.delete(aiSummary).where(replacedBy(transaction, kind, messageId));
      await transaction
        .insert(aiSummary)
        .values({
          kind,
          messageId,
          model: prompt.model,
          promptVersion: prompt.version,
          outcome: result.outcome,
          ...summaryTextOf(result),
        })
        // The same thread opened on two devices at once is summarized twice: the first kept stays.
        .onConflictDoNothing();
    });
    return true;
  } catch (error) {
    if (isMessageGone(error)) {
      return false;
    }
    throw error;
  }
}
