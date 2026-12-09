import type { MailboxSummary, Thread, ThreadSummary } from '@mailbox/shared';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { fakeApi, testThread } from '../testing/fake-api.ts';
import { serverEvents } from '../testing/fake-event-source.ts';
import { renderApp } from '../testing/render-app.tsx';
import { mailboxSection, personalMailbox } from '../testing/test-mailboxes.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

// Mailbox ids are uuids, as the server tells them.
const personal = personalMailbox.id;

function requestsTo(fetchMock: ReturnType<typeof fakeApi>, path: string): number {
  return fetchMock.mock.calls.filter(([url]) => url.includes(path)).length;
}

/** A thread of one message, with an HTML body. */
const mailOfOneMessage: Thread = {
  id: 'thread-a',
  mailboxId: personal,
  subject: 'Contrat de prestation',
  messages: [
    {
      id: 'message-1',
      from: { name: 'Nadia Benali', address: 'nadia@example.com' },
      to: [{ name: 'Alex', address: personalMailbox.address }],
      cc: [],
      sentAt: '2026-11-07T17:42:00.000Z',
      bodyText: 'Bonjour',
      hasHtml: true,
      attachments: [],
    },
  ],
};

describe('following the server as it changes', () => {
  test('shows a new mail without reloading', async () => {
    let threads: ThreadSummary[] = [testThread('thread-a', false)];
    fakeApi({ threadPages: () => ({ threads, nextCursor: null }) });
    const { screen } = await renderApp('/inbox');
    await expect.element(screen.getByText('Sujet thread-a')).toBeVisible();

    threads = [testThread('thread-b', true), ...threads];
    serverEvents().tell({ type: 'mailboxChanged', mailboxId: personal });

    await expect.element(screen.getByText('Sujet thread-b')).toBeVisible();
  });

  test('follows the synchronisation of a mailbox in the settings', async () => {
    let mailbox: MailboxSummary = {
      ...personalMailbox,
      sync: { state: 'copying', copiedCount: 9000, totalCount: 9761 },
    };
    fakeApi({ mailboxes: () => ({ mailboxes: [mailbox] }) });
    const { screen } = await renderApp('/settings');
    const section = mailboxSection(screen);
    await expect.element(section.getByText(/Copie en cours/)).toBeVisible();

    mailbox = { ...personalMailbox, sync: { state: 'upToDate', checkedAt: null } };
    serverEvents().tell({ type: 'mailboxChanged', mailboxId: personalMailbox.id });

    await expect.element(section.getByText('À jour')).toBeVisible();
  });
});

describe('following the server, without reading more than needed', () => {
  test('leaves alone the list of a mailbox another one changed in', async () => {
    const fetchMock = fakeApi();
    const { screen } = await renderApp(`/inbox?mailbox=${personal}`);
    await expect.element(screen.getByText('Aucun mail ici.')).toBeVisible();
    const before = requestsTo(fetchMock, '/api/threads?');

    serverEvents().tell({ type: 'mailboxChanged', mailboxId: crypto.randomUUID() });
    serverEvents().tell({ type: 'mailboxChanged', mailboxId: personal });

    await expect.poll(() => requestsTo(fetchMock, '/api/threads?')).toBe(before + 1);
  });

  // Regression: the open thread was read again whatever mailbox changed, a large one too.
  test('leaves alone the open thread of another mailbox', async () => {
    const fetchMock = fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => mailOfOneMessage,
      messageBody: () => ({ html: '<p>Bonjour</p>' }),
    });
    await renderApp('/inbox/thread-a');
    await expect.poll(() => requestsTo(fetchMock, '/threads/thread-a')).toBe(1);
    const mailboxReads = requestsTo(fetchMock, '/api/mailboxes');

    serverEvents().tell({ type: 'mailboxChanged', mailboxId: crypto.randomUUID() });
    serverEvents().tell({ type: 'mailboxChanged', mailboxId: personal });

    await expect.poll(() => requestsTo(fetchMock, '/api/mailboxes')).toBe(mailboxReads + 2);
    await expect.poll(() => requestsTo(fetchMock, '/threads/thread-a')).toBe(2);
  });

  test('downloads the body of a mail once, even when told to read everything again', async () => {
    const fetchMock = fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => mailOfOneMessage,
      messageBody: () => ({ html: '<p>Bonjour</p>' }),
    });
    await renderApp('/inbox/thread-a');
    await expect.poll(() => requestsTo(fetchMock, '/body')).toBe(1);
    const threadReads = requestsTo(fetchMock, '/threads/thread-a');

    serverEvents().tell({ type: 'resync' });

    await expect.poll(() => requestsTo(fetchMock, '/threads/thread-a')).toBe(threadReads + 1);
    expect(requestsTo(fetchMock, '/body')).toBe(1);
  });
});

describe('following the server, once its stream is lost', () => {
  test('reads everything again once the lost stream is back', async () => {
    let mailboxes: MailboxSummary[] = [];
    fakeApi({ mailboxes: () => ({ mailboxes }) });
    const { screen } = await renderApp('/inbox');
    await expect.element(screen.getByText(/Connecte ta boîte mail/)).toBeVisible();

    mailboxes = [personalMailbox];
    serverEvents().reconnect();

    await expect
      .element(screen.getByRole('navigation').getByText(personalMailbox.address))
      .toBeVisible();
  });

  // Regression: an answer that is no stream, such as the 502 of a proxy while the api restarted,
  // made the browser give the stream up for good, and the app followed the server no more.
  test('opens a new stream when the browser gives one up, then reads everything again', async () => {
    let mailboxes: MailboxSummary[] = [];
    fakeApi({ mailboxes: () => ({ mailboxes }) });
    const { screen } = await renderApp('/inbox');
    await expect.element(screen.getByText(/Connecte ta boîte mail/)).toBeVisible();
    const givenUp = serverEvents();

    mailboxes = [personalMailbox];
    givenUp.giveUp();
    await expect.poll(() => givenUp !== serverEvents(), { timeout: 3000 }).toBe(true);
    serverEvents().open();

    await expect
      .element(screen.getByRole('navigation').getByText(personalMailbox.address))
      .toBeVisible();
  });
});
