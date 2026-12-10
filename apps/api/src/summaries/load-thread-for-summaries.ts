import { setImmediate as nextTurn } from 'node:timers/promises';
import {
  MAX_RAW_INPUT_LENGTH,
  type PreparedMessage,
  prepareMailText,
  sendableText,
} from '@mailbox/ai';
import { type Database, mailbox, message, thread } from '@mailbox/db';
import { asc, eq, inArray, sql } from 'drizzle-orm';

/** What the summaries of a thread need to know of it before reading its messages. */
export type ThreadSummaryState = {
  /** The address of the mailbox: a message sent from it is the owner's. */
  mailboxAddress: string;
  subject: string;
  /** Its messages, in the order of the thread. */
  messageIds: string[];
};

/** One query, no body read: undefined when the thread does not exist. */
export async function findThreadSummaryState(
  database: Database,
  threadId: string,
): Promise<ThreadSummaryState | undefined> {
  const rows = await database
    .select({ subject: thread.subject, mailboxAddress: mailbox.address, messageId: message.id })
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
  return { mailboxAddress, subject, messageIds: rows.map((row) => row.messageId) };
}

// What Claude knows the message at this position of its thread by: never its id.
function messageRef(position: number): string {
  return `m${position + 1}`;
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

// Each body as far as Claude may read it, and the HTML only when there is no text: the HTML is
// by far the heaviest column, and the text is what Claude reads when there is one.
function readBodies(database: Database, messageIds: string[]) {
  return database
    .select({
      id: message.id,
      fromName: message.fromName,
      fromAddress: message.fromAddress,
      sentAt: message.sentAt,
      text: sql<string | null>`left(${message.bodyText}, ${MAX_RAW_INPUT_LENGTH})`,
      html: sql<string | null>`case when ${message.bodyText} is null
        then left(${message.bodyHtml}, ${MAX_RAW_INPUT_LENGTH}) end`,
    })
    .from(message)
    .where(inArray(message.id, messageIds));
}

type StoredBody = Awaited<ReturnType<typeof readBodies>>[number];

// Addresses are compared without case, as mail servers do. Of the text, only what Claude may ever
// be sent is kept.
function prepareMessage(row: StoredBody, ref: string, mailboxAddress: string): PreparedMessage {
  const { fromName, fromAddress, sentAt } = row;
  const fromSelf = fromAddress.toLowerCase() === mailboxAddress.toLowerCase();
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
