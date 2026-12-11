import type { ReceivedRequest } from '@mailbox/ai/testing';
import { aiSummary, type Database } from '@mailbox/db';
import { type SummaryEvent, summaryEventSchema, threadSummariesPath } from '@mailbox/shared';
import { inArray } from 'drizzle-orm';
import * as z from 'zod';
import { readEventsUntilEnd } from './event-stream.ts';
import type { FakeClaudeByPrompt } from './fake-claude-by-prompt.ts';
import type { RunningApi } from './start-api.ts';
import { storedMessageIds } from './test-mail.ts';

const TIME_ZONE = 'Europe/Paris';

/** How the app asks for the summaries of a thread. */
export interface SummariesRequest {
  /** True for a click on « Résumer »; false, the default, for a thread only opened. */
  ask?: boolean;
  /** The time zone of the reader; none at all when null. */
  timeZone?: string | null;
}

/** Where the summaries of a thread are read. */
export function summariesUrl(
  api: RunningApi,
  threadId: string,
  { ask = false, timeZone = TIME_ZONE }: SummariesRequest = {},
) {
  const query = new URLSearchParams(timeZone === null ? {} : { timeZone });
  if (ask) {
    query.set('ask', 'true');
  }
  return `${api.url}/api${threadSummariesPath(threadId)}?${query}`;
}

/**
 * Opens the summaries of a thread as the app does: the stream is open, nothing read yet. A reader
 * leaves through `leaving`.
 */
export function openSummaries(
  api: RunningApi,
  cookie: string,
  threadId: string,
  { leaving, ...request }: SummariesRequest & { leaving?: AbortSignal } = {},
): Promise<Response> {
  const init: RequestInit = { headers: { cookie } };
  if (leaving !== undefined) {
    init.signal = leaving;
  }
  return fetch(summariesUrl(api, threadId, request), init);
}

/** Every summary event of a thread, read until the api ends the stream. */
export function readSummaries(
  api: RunningApi,
  cookie: string,
  threadId: string,
  request?: SummariesRequest,
): Promise<SummaryEvent[]> {
  return readEventsUntilEnd(summariesUrl(api, threadId, request), cookie, summaryEventSchema);
}

/** The summary of each message these events told, by message id. */
export function messageSummariesOf(events: SummaryEvent[]): Map<string, string | null> {
  return new Map(
    events.flatMap((event) =>
      event.type === 'messages'
        ? event.summaries.map(({ messageId, summary }) => [messageId, summary] as const)
        : [],
    ),
  );
}

/** The summaries kept for these messages, whatever model and prompt made them. */
export function keptSummaries(database: Database, messageIds: string[]) {
  return database
    .select({
      kind: aiSummary.kind,
      messageId: aiSummary.messageId,
      model: aiSummary.model,
      promptVersion: aiSummary.promptVersion,
      outcome: aiSummary.outcome,
      summary: aiSummary.summary,
    })
    .from(aiSummary)
    .where(inArray(aiSummary.messageId, messageIds));
}

/** The summaries kept for the messages of a thread, whatever model and prompt made them. */
export async function keptSummariesOfThread(database: Database, threadId: string) {
  return keptSummaries(database, await storedMessageIds(database, threadId));
}

const promptSchema = z.object({ messages: z.array(z.object({ content: z.string() })) });

/** What a request gave Claude to read: the thread as data, then the task. */
export function promptTextOf(request: ReceivedRequest | undefined): string {
  return promptSchema
    .parse(request?.body)
    .messages.map(({ content }) => content)
    .join('\n');
}

/** The summary of the conversation that `scriptConversation` has Claude write. */
export const SCRIPTED_SUMMARY = 'Camille envoie le devis signé.';

/** That summary told whole, as an opening tells it once kept. */
export const KEPT_CONVERSATION: SummaryEvent = {
  type: 'conversation',
  summary: SCRIPTED_SUMMARY,
  expectedOfYou: 'Valide-le avant vendredi 11 décembre.',
  complete: true,
};

/** Claude writes this summary of the conversation in three pieces. */
export function scriptConversation(claude: FakeClaudeByPrompt): void {
  claude.conversation.reply([
    '<resume>Camille ',
    'envoie le devis signé.</resume>\n<a_toi>Valide-le ',
    'avant vendredi 11 décembre.</a_toi>',
  ]);
}

/** Claude summarizes each of these messages, by ref. */
export function scriptMessages(claude: FakeClaudeByPrompt, refs: string[]): void {
  claude.messages.replyJson({
    summaries: refs.map((ref) => ({ ref, summary: `Résumé de ${ref}.` })),
  });
}
