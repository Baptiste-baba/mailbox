import { sql } from 'drizzle-orm';
import {
  check,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { message } from './message.ts';

export const aiSummaryKind = pgEnum('ai_summary_kind', ['message', 'conversation']);

/** How a summary ended: with a text, or with the reason there is none. */
export const aiSummaryOutcome = pgEnum('ai_summary_outcome', [
  'summarized',
  'refused',
  'invalid_output',
]);

/** What Claude made of a message or of a conversation, kept so that opening it again costs nothing. */
export const aiSummary = pgTable(
  'ai_summary',
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: aiSummaryKind().notNull(),
    /** The message summarized; for a conversation, the last message of the thread when it was made. */
    messageId: uuid()
      .notNull()
      .references(() => message.id, { onDelete: 'cascade' }),
    model: text().notNull(),
    promptVersion: integer().notNull(),
    outcome: aiSummaryOutcome().notNull(),
    /** Filled if and only if the outcome is `summarized`. */
    summary: text(),
    /** What the conversation expects of the user, when it expects something. */
    expectedOfYou: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Also the index that reads the summaries of a thread, message by message.
    unique('ai_summary_cache_key_unique').on(
      table.messageId,
      table.kind,
      table.model,
      table.promptVersion,
    ),
    check(
      'ai_summary_text_iff_summarized',
      sql`(${table.summary} is not null) = (${table.outcome} = 'summarized')`,
    ),
  ],
);
