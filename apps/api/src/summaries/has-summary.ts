import { aiSummary, type Database, message } from '@mailbox/db';
import { and, eq, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

// Any summary kept counts, whatever model and version of a prompt made it, and so does the reason
// Claude gave for none: a thread with one is followed, its summaries come by themselves. Both checks
// read the unique index of the summaries, which starts with the message.

/** Whether a summary is kept for this message. */
export function messageHasSummary(database: Database, messageId: AnyPgColumn): SQL<boolean> {
  const kept = database
    .select({ one: sql`1` })
    .from(aiSummary)
    .where(eq(aiSummary.messageId, messageId));
  return sql<boolean>`exists ${kept}`;
}

/**
 * Whether a summary is kept for a message of this thread. Queries and not bare columns: the
 * relational queries of Drizzle rename every column of their extras after their own table.
 */
export function threadHasSummary(database: Database, threadId: AnyPgColumn): SQL<boolean> {
  const summarized = database
    .select({ one: sql`1` })
    .from(message)
    .where(and(eq(message.threadId, threadId), messageHasSummary(database, message.id)));
  return sql<boolean>`exists ${summarized}`;
}
