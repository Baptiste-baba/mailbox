import type { ProviderChanges } from '@mailbox/shared';
import * as z from 'zod';
import { askGmailIfThere } from './ask-gmail.ts';
import { gmailHistoryRecordSchema, sortGmailChanges } from './sort-gmail-changes.ts';

/** Records asked for in a page of history: as many as Gmail gives unless told otherwise. */
const PAGE_SIZE = 100;

const gmailHistorySchema = z.object({
  /** Absent when nothing changed. Records come oldest first. */
  history: z.array(gmailHistoryRecordSchema).optional(),
  nextPageToken: z.string().optional(),
  /** Where the history of the mailbox stands now. */
  historyId: z.string().regex(/^\d{1,20}$/),
});

type GmailHistoryPage = z.output<typeof gmailHistorySchema>;

/**
 * A page of the history since a point, the first that holds records or ends it: Gmail may give a
 * page without any that still announces more.
 */
async function readHistoryPage(
  accessToken: string,
  cursor: string,
): Promise<GmailHistoryPage | null> {
  const query = new URLSearchParams({ startHistoryId: cursor, maxResults: String(PAGE_SIZE) });
  let page = await askGmailIfThere(accessToken, `/history?${query}`, gmailHistorySchema);
  while (page !== null && (page.history ?? []).length === 0 && page.nextPageToken !== undefined) {
    query.set('pageToken', page.nextPageToken);
    page = await askGmailIfThere(accessToken, `/history?${query}`, gmailHistorySchema);
  }
  return page;
}

/**
 * What changed in a Gmail mailbox since a point of its history, a page of records at a time: the
 * messages to read again, and those the mirror no longer holds. Null when Gmail no longer keeps
 * the history since that point (HTTP 404, measured: it keeps about a week of it).
 * @throws AppError MAIL_PROVIDER_UNAVAILABLE
 */
export async function listGmailChanges(
  accessToken: string,
  cursor: string,
): Promise<ProviderChanges | null> {
  const page = await readHistoryPage(accessToken, cursor);
  if (page === null) {
    return null;
  }
  const records = page.history ?? [];
  const moreFollow = page.nextPageToken !== undefined;
  // More records follow: they are asked for from the last one read, not with the page token, so
  // that a cursor alone always tells where the reading stands.
  const lastRead = moreFollow ? records.at(-1)?.id : undefined;
  return { ...sortGmailChanges(records), nextCursor: lastRead ?? page.historyId, moreFollow };
}
