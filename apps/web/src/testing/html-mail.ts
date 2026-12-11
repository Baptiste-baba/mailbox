import { MAIL_FRAME_PATH, type Thread } from '@mailbox/shared';
import { expect } from 'vitest';
import { fakeApi, testThread } from './fake-api.ts';
import { type AppScreen, renderApp } from './render-app.tsx';

/** The text of the mail of `threadOfOneMail`, which stands in for its HTML when it must. */
export const MAIL_TEXT = 'Bonjour Alex, voici le contrat.';

/** A thread of one message, which has an HTML body unless told otherwise. */
export function threadOfOneMail(hasHtml = true): Thread {
  return {
    id: 'thread-a',
    mailboxId: 'mailbox-personal',
    subject: 'Contrat de prestation',
    messages: [
      {
        id: 'message-1',
        from: { name: 'Nadia Benali', address: 'nadia@example.com' },
        to: [{ name: 'Alex', address: 'alex@example.com' }],
        cc: [],
        sentAt: '2026-11-07T17:42:00.000Z',
        bodyText: MAIL_TEXT,
        hasHtml,
        attachments: [],
      },
    ],
    hasSummary: false,
  };
}

/** Opens the thread whose message has the given HTML body, the first of a list of two. */
export function openMailWith(html: string) {
  fakeApi({
    threadPages: () => ({
      threads: [testThread('thread-a', false), testThread('thread-b', false)],
      nextCursor: null,
    }),
    thread: () => threadOfOneMail(),
    messageBody: () => ({ html }),
  });
  return renderApp('/inbox/thread-a');
}

/** The frame the mail is shown in, and its page, once the mail is written in it. */
export async function shownMail(
  screen: AppScreen,
): Promise<{ frame: HTMLIFrameElement; page: Document }> {
  const located = screen.getByTitle('Contenu du mail');
  await expect.element(located).toBeInTheDocument();
  const frame = located.element();
  if (!(frame instanceof HTMLIFrameElement)) {
    throw new Error('The mail is not in a frame');
  }
  // The empty page already holds the line breaks of its markup: the mail is in once an element is.
  const written = () => {
    const page = frame.contentDocument;
    return page?.location.pathname === MAIL_FRAME_PATH && page.body.childElementCount > 0
      ? page
      : undefined;
  };
  await expect.poll(written).toBeDefined();
  const page = written();
  if (page === undefined) {
    throw new Error('The frame of the mail has no page');
  }
  return { frame, page };
}
