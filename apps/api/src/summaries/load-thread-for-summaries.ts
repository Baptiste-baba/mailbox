import { setImmediate as nextTurn } from 'node:timers/promises';
import {
  MAX_RAW_INPUT_LENGTH,
  messageRef,
  type PreparedMessage,
  prepareMailText,
  sendableText,
} from '@mailbox/ai';
import { type Database, mailbox, message, readableBodyColumns, thread } from '@mailbox/db';
import { isSameAddress } from '@mailbox/shared';
import { asc, eq, inArray } from 'drizzle-orm';
import { messageHasSummary } from './has-summary.ts';

/** What the summaries of a thread need to know of it before reading its messages. */
export type ThreadSummaryState = {
  /** The address of the mailbox: a message sent from it is the owner's. */
  mailboxAddress: string;
  subject: string;
  /** Its messages, in the order of the thread. */
  messageIds: string[];
  /** Whether a summary is kept for one of its messages, whatever made it: the thread is followed. */
  hasSummary: boolean;
};

/** One query, no body read: undefined when the thread does not exist. */
export async function findThreadSummaryState(
  database: Database,
  threadId: string,
): Promise<ThreadSummaryState | undefined> {
  const rows = await database
    .select({
      subject: thread.subject,
      mailboxAddress: mailbox.address,
      messageId: message.id,
      // Message by message: a check of the whole thread on each row would read it once per message.
      summarized: messageHasSummary(database, message.id),
    })
    .from(thread)
    .innerJoin(mailbox, eq(mailbox.id, thread.mailboxId))
    .innerJoin(message, eq(message.threadId, thread.id))
    .where(eq(thread.id, threadId))
    .orderBy(asc(message.sentAt), asc(message.id));
  const [first] = rows;
  if (first === undefined) {
    return undefined;
  }
  const { subject, mailboxAddress } = first;
  return {
    mailboxAddress,
    subject,
    messageIds: rows.map((row) => row.messageId),
    hasSummary: rows.some((row) => row.summarized),
  };
}

/** The id of the message each ref names, among the messages of a thread given in its order. */
export function messageIdOfRef(messageIds: string[]): (ref: string) => string {
  const ids = new Map(messageIds.map((id, position) => [messageRef(position), id]));
  return (ref) => {
    const id = ids.get(ref);
    // Each ref was given to a message of this very list.
    if (id === undefined) {
      throw new Error(`No message of the thread is named ${ref}`);
    }
    return id;
  };
}

// Bodies are read this many messages at a time, each group prepared and let go before the next:
// at the raw cap, ten bodies are 2 million characters at most in memory at once, whatever the
// length of the thread, and a thread of a hundred messages takes ten queries.
const BODIES_PER_QUERY = 10;

// Each body as far as Claude may read it: the text is what Claude reads when there is one.
function readBodies(database: Database, messageIds: string[]) {
  return database
    .select({
      id: message.id,
      fromName: message.fromName,
      fromAddress: message.fromAddress,
      sentAt: message.sentAt,
      ...readableBodyColumns(MAX_RAW_INPUT_LENGTH),
    })
    .from(message)
    .where(inArray(message.id, messageIds));
}

type StoredBody = Awaited<ReturnType<typeof readBodies>>[number];

// Of the text, only what Claude may ever be sent is kept.
function prepareMessage(row: StoredBody, ref: string, mailboxAddress: string): PreparedMessage {
  const { fromName, fromAddress, sentAt } = row;
  const fromSelf = isSameAddress(fromAddress, mailboxAddress);
  return { ref, fromName, fromSelf, sentAt, text: sendableText(prepareMailText(row)) };
}

/**
 * The messages of a thread as Claude reads them, read a group at a time. A message removed since
 * its thread was read is left out, and the others keep their ref.
 */
export async function loadMessagesForSummaries(
  database: Database,
  messageIds: string[],
  mailboxAddress: string,
): Promise<PreparedMessage[]> {
  const prepared: PreparedMessage[] = [];
  for (let start = 0; start < messageIds.length; start += BODIES_PER_QUERY) {
    const group = messageIds.slice(start, start + BODIES_PER_QUERY);
    const byId = new Map((await readBodies(database, group)).map((row) => [row.id, row]));
    for (const [offset, id] of group.entries()) {
      const row = byId.get(id);
      // One mail at a time, each on a turn of the event loop of its own: a long thread of heavy
      // mails never holds up the other requests of the api for its whole length.
      await nextTurn();
      if (row !== undefined) {
        prepared.push(prepareMessage(row, messageRef(start + offset), mailboxAddress));
      }
    }
  }
  return prepared;
}
