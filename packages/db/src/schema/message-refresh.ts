import { bigint, index, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { mailbox } from './mailbox.ts';

/**
 * A mail its provider told changed, waiting to be read again. Reading the changes of a mailbox
 * goes on from where it stands while these are read, a few minutes at a time: one action may
 * change thousands of mails at once.
 */
export const messageRefresh = pgTable(
  'message_refresh',
  {
    /** Tells the order the changes were told in: the latest is read first. */
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    mailboxId: uuid()
      .notNull()
      .references(() => mailbox.id, { onDelete: 'cascade' }),
    providerMessageId: text().notNull(),
  },
  (table) => [
    unique('message_refresh_mailbox_message_unique').on(table.mailboxId, table.providerMessageId),
    // The next mail of a mailbox to read is found here, read backwards.
    index('message_refresh_mailbox_idx').on(table.mailboxId, table.id),
  ],
);
