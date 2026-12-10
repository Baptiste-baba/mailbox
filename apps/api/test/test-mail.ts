import { randomUUID } from 'node:crypto';
import { type Database, mailbox, message, SecretBox, thread } from '@mailbox/db';
import { asc, eq, sql } from 'drizzle-orm';

/** What stands for the encrypted token of a test mailbox: no answer of the api may contain it. */
export const TEST_REFRESH_TOKEN = 'sealed-refresh-token';

function testSecretBox(): SecretBox {
  return new SecretBox(Buffer.from(process.env.MAILBOX_SECRET_KEY ?? '', 'base64'));
}

/** A refresh token as the api stores it, encrypted with the key of `.env.test`. */
export function sealTestToken(refreshToken: string): string {
  return testSecretBox().seal(refreshToken);
}

/** The stored fields of a mailbox, its refresh token in clear, or nothing when it is gone. */
export async function storedMailbox(database: Database, mailboxId: string) {
  const [stored] = await database.select().from(mailbox).where(eq(mailbox.id, mailboxId));
  return stored && { ...stored, refreshToken: testSecretBox().open(stored.refreshTokenEncrypted) };
}

/** No mailbox, and so no mail: everything a mailbox owns goes with it. */
export async function resetMailTables(database: Database): Promise<void> {
  await database.execute(sql`truncate mailbox cascade`);
}

type TestMailbox = Pick<typeof mailbox.$inferInsert, 'name' | 'address'> &
  Partial<typeof mailbox.$inferInsert>;

/** A connected mailbox, stored as if the user had signed in at the provider: its id. */
export async function insertTestMailbox(database: Database, values: TestMailbox): Promise<string> {
  const [stored] = await database
    .insert(mailbox)
    .values({
      provider: 'gmail',
      color: 'navy',
      refreshTokenEncrypted: TEST_REFRESH_TOKEN,
      ...values,
    })
    .returning({ id: mailbox.id });
  return idOf(stored);
}

interface TestThread {
  /** When its latest message was sent. */
  lastMessageAt: Date;
  unread?: boolean;
  inInbox?: boolean;
  /** Messages are one minute apart, the latest at `lastMessageAt`. */
  messageCount?: number;
  /** The text of every message; by default a short one that tells them apart. */
  messageText?: string;
}

/** Who sends the messages of a test thread. */
export const TEST_SENDER = { name: 'Camille Roux', address: 'camille.roux@example.com' };
const TEST_RECIPIENTS = [{ name: 'Alex Martin', address: 'alex.martin@example.com' }];

/** A thread and its messages, stored as a synchronisation would: its id. */
export async function insertTestThread(
  database: Database,
  mailboxId: string,
  { lastMessageAt, unread = false, inInbox = true, messageCount = 1, messageText }: TestThread,
): Promise<string> {
  const providerThreadId = randomUUID();
  const sender = TEST_SENDER;
  const snippet = 'Bonjour, voici le devis signé.';
  const [stored] = await database
    .insert(thread)
    .values({
      mailboxId,
      providerThreadId,
      subject: 'Devis signé',
      senderName: sender.name,
      senderAddress: sender.address,
      snippet,
      lastMessageAt,
      messageCount,
      unread,
      inInbox,
      hasAttachments: false,
    })
    .returning({ id: thread.id });
  const threadId = idOf(stored);
  await database.insert(message).values(
    Array.from({ length: messageCount }, (_, index) => ({
      threadId,
      mailboxId,
      providerMessageId: `${providerThreadId}-${index}`,
      fromName: sender.name,
      fromAddress: sender.address,
      toRecipients: TEST_RECIPIENTS,
      ccRecipients: [],
      sentAt: new Date(lastMessageAt.getTime() - (messageCount - 1 - index) * 60_000),
      snippet,
      bodyText: messageText ?? `${snippet}\n\nMessage ${index + 1}`,
      unread,
      inInbox,
    })),
  );
  return threadId;
}

interface TestMessage {
  sentAt: Date;
  from?: { name: string; address: string };
  /** Null for a mail sent as HTML only. */
  bodyText?: string | null;
  bodyHtml?: string;
}

/** A message added to a stored thread, as a synchronisation stores a reply: its id. */
export async function insertTestMessage(
  database: Database,
  threadId: string,
  { sentAt, from = TEST_SENDER, bodyText = 'Merci, bien reçu.', bodyHtml }: TestMessage,
): Promise<string> {
  const [owner] = await database
    .select({ mailboxId: thread.mailboxId })
    .from(thread)
    .where(eq(thread.id, threadId));
  if (owner === undefined) {
    throw new Error('No such thread');
  }
  const [stored] = await database
    .insert(message)
    .values({
      threadId,
      mailboxId: owner.mailboxId,
      providerMessageId: randomUUID(),
      fromName: from.name,
      fromAddress: from.address,
      toRecipients: TEST_RECIPIENTS,
      ccRecipients: [],
      sentAt,
      snippet: (bodyText ?? '').slice(0, 100),
      bodyText,
      bodyHtml,
      unread: false,
      inInbox: true,
    })
    .returning({ id: message.id });
  return idOf(stored);
}

/** The ids of the messages of a thread, in its order. */
export async function storedMessageIds(database: Database, threadId: string): Promise<string[]> {
  const stored = await database
    .select({ id: message.id })
    .from(message)
    .where(eq(message.threadId, threadId))
    .orderBy(asc(message.sentAt), asc(message.id));
  return stored.map(({ id }) => id);
}

function idOf(stored: { id: string } | undefined): string {
  if (stored === undefined) {
    throw new Error('The insert returned no row');
  }
  return stored.id;
}
