import type { Message, Thread } from '@mailbox/shared';
import { fakeApi, testMailboxes, testThread } from './fake-api.ts';
import { summaryStreams } from './fake-summary-stream.ts';
import { renderApp } from './render-app.tsx';

const own = testMailboxes.mailboxes[0]?.address ?? '';
const alex = { name: 'Alex', address: own };
const nadia = { name: 'Nadia Benali', address: 'nadia@example.com' };

/** A message between Alex, the owner of the mailbox, and Nadia. */
export function testMessage(id: string, from: 'alex' | 'nadia', bodyText: string): Message {
  return {
    id,
    from: from === 'alex' ? alex : nadia,
    to: [from === 'alex' ? nadia : alex],
    cc: [],
    sentAt: '2026-11-07T17:42:00.000Z',
    bodyText,
    hasHtml: false,
    attachments: [],
  };
}

// Both threads were summarized before: followed, their summaries come as they open.

/** A thread of one mail. */
export const quoteThread: Thread = {
  id: 'thread-a',
  mailboxId: 'mailbox-personal',
  subject: 'Devis de la cuisine',
  messages: [testMessage('message-q', 'nadia', 'Bonjour Alex,\n\nVoici le devis pour la cuisine.')],
  hasSummary: true,
};

/** A conversation of three messages: the last one opens with the thread. */
export const contractThread: Thread = {
  id: 'thread-a',
  mailboxId: 'mailbox-personal',
  subject: 'Contrat de prestation',
  messages: [
    testMessage('message-1', 'nadia', 'Première version du contrat.'),
    testMessage('message-2', 'alex', 'Merci, je relis ce soir.'),
    testMessage('message-3', 'nadia', 'Voici la version finale.'),
  ],
  hasSummary: true,
};

export const aiConfigured = () => ({ configured: true });

/**
 * Opens `thread` with the AI set up; the summaries it asks for are told by the test, through the
 * streams, and its requests are recorded.
 */
export async function openWithAi(thread: Thread) {
  const streams = summaryStreams();
  const fetchMock = fakeApi({
    threadPages: () => ({ threads: [testThread(thread.id, false)], nextCursor: null }),
    thread: () => thread,
    aiStatus: aiConfigured,
    threadSummaries: streams.answer,
  });
  const app = await renderApp(`/inbox/${thread.id}`);
  return { ...app, streams, fetchMock };
}

/** Opens `thread`, followed, with the AI set up; its summaries are told by the test. */
export async function openWithSummaries(thread: Thread) {
  const opened = await openWithAi(thread);
  return { ...opened, stream: await opened.streams.opening(1) };
}
