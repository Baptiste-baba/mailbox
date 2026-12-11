import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { databaseUrlSchema } from '@mailbox/config';
import {
  createDatabase,
  type Database,
  mailbox,
  message,
  readableBodyColumns,
  thread,
} from '@mailbox/db';
import { isSameAddress } from '@mailbox/shared';
import { asc, desc, eq, lte, sql } from 'drizzle-orm';
import { MAX_RAW_INPUT_LENGTH, prepareMailText, sendableText } from '../src/index.ts';
import { prepareSenderName } from '../src/mail-text/prepare-sender-name.ts';
import type { EvalMessage, EvalThread } from './eval-thread.ts';
import { guessLanguage } from './guess-language.ts';
import { LOCAL_DIRECTORY, LOCAL_SAMPLE_FILE, type LocalSample } from './local-sample.ts';
import { runScript, ScriptUsageError } from './run-script.ts';
import {
  type Candidate,
  type ContentFeatures,
  type FeaturesOf,
  pickThreads,
  type SampledThread,
} from './sample-kinds.ts';

// The most recent threads the sample is drawn from: a few fields each, enough to find every kind
// in years of mail. The bodies of a thread are only read when its kind needs its text.
const CANDIDATE_COUNT = 10_000;
// A longer thread is rare, and would cost more to summarize than the rest of the sample.
const MAX_MESSAGES = 20;

const USAGE = 'Usage: pnpm --filter @mailbox/ai eval:sample (no argument)';
const NO_DATABASE =
  'DATABASE_URL is missing or invalid: it is read from .env.development, or from .env.development.local where it is set.';

function readCandidates(database: Database): Promise<Candidate[]> {
  return database
    .select({
      id: thread.id,
      subject: thread.subject,
      messageCount: thread.messageCount,
      firstSender: sql<string>`lower((array_agg(${message.fromAddress} order by ${message.sentAt}))[1])`,
      htmlOnly: sql<boolean>`bool_and(${message.bodyText} is null and ${message.bodyHtml} is not null)`,
    })
    .from(thread)
    .innerJoin(message, eq(message.threadId, thread.id))
    .where(lte(thread.messageCount, MAX_MESSAGES))
    .groupBy(thread.id)
    .orderBy(desc(thread.lastMessageAt))
    .limit(CANDIDATE_COUNT);
}

// As the api reads them: each body as far as Claude may read it.
function readMessages(database: Database, threadId: string) {
  return database
    .select({
      fromName: message.fromName,
      fromAddress: message.fromAddress,
      mailboxAddress: mailbox.address,
      sentAt: message.sentAt,
      ...readableBodyColumns(MAX_RAW_INPUT_LENGTH),
    })
    .from(message)
    .innerJoin(mailbox, eq(mailbox.id, message.mailboxId))
    .where(eq(message.threadId, threadId))
    .orderBy(asc(message.sentAt), asc(message.id));
}

type StoredMessage = Awaited<ReturnType<typeof readMessages>>[number];

// As the api tells the messages of the owner.
function isFromOwner(row: StoredMessage): boolean {
  return isSameAddress(row.fromAddress, row.mailboxAddress);
}

// Each thread is read once at most, and only what tells its kind is kept of it.
function featuresReader(database: Database): FeaturesOf {
  const known = new Map<string, Promise<ContentFeatures>>();
  const read = async (threadId: string): Promise<ContentFeatures> => {
    const rows = await readMessages(database, threadId);
    const [first] = rows;
    const last = rows.at(-1);
    return {
      firstLanguage: first === undefined ? 'unknown' : guessLanguage(prepareMailText(first)),
      lastTextLength: last === undefined ? 0 : prepareMailText(last).length,
      ownerWrote: rows.some(isFromOwner),
    };
  };
  return (threadId) => {
    const features = known.get(threadId) ?? read(threadId);
    known.set(threadId, features);
    return features;
  };
}

// No address is kept: the name of a sender loses any it holds, as Claude would read it.
function toEvalMessage(row: StoredMessage): EvalMessage {
  return {
    fromName: prepareSenderName(row.fromName),
    fromSelf: isFromOwner(row),
    sentAt: row.sentAt.toISOString(),
    ...(row.text === null ? {} : { text: row.text }),
    ...(row.html === null ? {} : { html: row.html }),
  };
}

async function drawSample(database: Database, picks: SampledThread[]): Promise<LocalSample> {
  const threads: EvalThread[] = [];
  for (const { candidate, name } of picks) {
    const rows = await readMessages(database, candidate.id);
    threads.push({ name, subject: candidate.subject, messages: rows.map(toEvalMessage) });
  }
  return { threads };
}

// Counts only: the sample itself is never shown.
function describeSample(sample: LocalSample, picks: SampledThread[], databaseName: string): string {
  const messagesOf = (name: string) =>
    sample.threads.find((thread) => thread.name === name)?.messages ?? [];
  const kinds = [...new Set(picks.map((pick) => pick.kind))].map((kind) => {
    const ofKind = picks.filter((pick) => pick.kind === kind);
    const messageCount = ofKind.reduce((sum, pick) => sum + messagesOf(pick.name).length, 0);
    return `- ${kind}: ${ofKind.length} threads, ${messageCount} messages`;
  });
  const messages = sample.threads.flatMap((thread) => thread.messages);
  const characters = messages.reduce(
    (sum, { text, html }) =>
      sum + sendableText(prepareMailText({ text: text ?? null, html: html ?? null })).length,
    0,
  );
  return [
    `Sampled ${sample.threads.length} threads of ${databaseName} into ${fileURLToPath(LOCAL_SAMPLE_FILE)}`,
    ...kinds,
    `In all: ${messages.length} messages, ${characters} characters of text once prepared.`,
  ].join('\n');
}

async function main(): Promise<void> {
  if (process.argv.length > 2) throw new ScriptUsageError(USAGE);
  const databaseUrl = databaseUrlSchema.safeParse(process.env.DATABASE_URL);
  if (!databaseUrl.success) throw new ScriptUsageError(NO_DATABASE);
  const database = createDatabase(databaseUrl.data, (error) => {
    throw error;
  });
  try {
    const picks = await pickThreads(await readCandidates(database), featuresReader(database));
    const sample = await drawSample(database, picks);
    await mkdir(LOCAL_DIRECTORY, { recursive: true });
    await writeFile(LOCAL_SAMPLE_FILE, JSON.stringify(sample));
    const databaseName = new URL(databaseUrl.data).pathname.slice(1);
    process.stdout.write(`${describeSample(sample, picks, databaseName)}\n`);
  } finally {
    await database.$client.end();
  }
}

await runScript(main);
