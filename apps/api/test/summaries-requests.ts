import type { ReceivedRequest } from '@mailbox/ai/testing';
import { aiSummary, type Database } from '@mailbox/db';
import { type SummaryEvent, summaryEventSchema, threadSummariesPath } from '@mailbox/shared';
import { inArray } from 'drizzle-orm';
import * as z from 'zod';
import { readEventsUntilEnd } from './event-stream.ts';
import type { FakeClaudeByPrompt } from './fake-claude-by-prompt.ts';
import type { RunningApi } from './start-api.ts';

const TIME_ZONE = 'Europe/Paris';

/** Where the summaries of a thread are read, in the time zone given (none when null). */
export function summariesUrl(
  api: RunningApi,
  threadId: string,
  timeZone: string | null = TIME_ZONE,
) {
  const query = timeZone === null ? '' : `?timeZone=${encodeURIComponent(timeZone)}`;
  return `${api.url}/api${threadSummariesPath(threadId)}${query}`;
}

/** Every summary event of a thread, read until the api ends the stream. */
export function readSummaries(
  api: RunningApi,
  cookie: string,
  threadId: string,
): Promise<SummaryEvent[]> {
  return readEventsUntilEnd(summariesUrl(api, threadId), cookie, summaryEventSchema);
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

const promptSchema = z.object({ messages: z.array(z.object({ content: z.string() })) });

/** What a request gave Claude to read: the thread as data, then the task. */
export function promptTextOf(request: ReceivedRequest | undefined): string {
  return promptSchema
    .parse(request?.body)
    .messages.map(({ content }) => content)
    .join('\n');
}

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
