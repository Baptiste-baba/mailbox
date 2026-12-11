import type { Message, Thread } from '@mailbox/shared';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { fakeApi, serverError, testMailboxes, testThread } from '../../testing/fake-api.ts';
import { refreshAndFail } from '../../testing/refresh-with-failure.ts';
import { renderApp } from '../../testing/render-app.tsx';

const own = testMailboxes.mailboxes[0]?.address ?? '';
const nadia = { name: 'Nadia Benali', address: 'nadia@example.com' };

const finalVersion: Message = {
  id: 'message-2',
  from: nadia,
  to: [{ name: 'Alex', address: own }],
  cc: [],
  sentAt: '2026-11-07T17:42:00.000Z',
  bodyText: 'Bonjour Alex,\n\nVoici la version finale.',
  hasHtml: false,
  attachments: [
    { id: 'file-1', fileName: 'Contrat_v3.pdf', mimeType: 'application/pdf', size: 214_016 },
  ],
};

const contract: Thread = {
  id: 'thread-a',
  mailboxId: 'mailbox-personal',
  subject: 'Contrat de prestation',
  messages: [
    {
      id: 'message-1',
      from: nadia,
      to: [{ name: 'Alex', address: own }],
      cc: [],
      sentAt: '2026-11-01T09:00:00.000Z',
      bodyText: 'Première version du contrat.',
      hasHtml: false,
      attachments: [],
    },
    finalVersion,
  ],
  hasSummary: false,
};

/** Alex's answer to the final version. */
const reply: Message = {
  ...finalVersion,
  id: 'message-3',
  from: { name: 'Alex', address: own },
  to: [nadia],
  sentAt: '2026-11-08T08:00:00.000Z',
  bodyText: 'Merci, je signe demain.',
  attachments: [],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('thread pane, a mail alone', () => {
  test('tells its sender under the subject, with who it went to and its mailbox, and nothing to fold', async () => {
    fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => ({ ...contract, messages: [{ ...finalVersion, attachments: [] }] }),
    });
    const { screen } = await renderApp('/inbox/thread-a');
    const mail = screen.getByRole('article');

    await expect.element(mail.getByText('Voici la version finale.')).toBeVisible();
    await expect.element(mail.getByText('Nadia Benali', { exact: true })).toBeVisible();
    await expect.element(mail.getByText('à toi')).toBeVisible();
    await expect.element(mail.getByText('Perso')).toBeVisible();
    expect(mail.getByText('Nadia Benali et toi').query()).toBeNull();
    expect(mail.getByRole('button').query()).toBeNull();
  });
});

describe('thread pane, a conversation', () => {
  test('opens the latest message and folds the earlier ones until asked', async () => {
    fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => contract,
    });
    const { screen } = await renderApp('/inbox/thread-a');

    await expect
      .element(screen.getByRole('heading', { name: 'Contrat de prestation' }))
      .toBeVisible();
    await expect.element(screen.getByText('Nadia Benali et toi')).toBeVisible();
    await expect.element(screen.getByText('Voici la version finale.')).toBeVisible();
    await expect.element(screen.getByText('Contrat_v3.pdf')).toBeVisible();
    const earlier = screen.getByRole('button', { name: /Première version du contrat/ });
    await expect.element(earlier).toHaveAttribute('aria-expanded', 'false');

    await earlier.click();

    // Unfolded, the message shows its recipients instead of its first line: count the open ones.
    await expect
      .poll(() => screen.getByRole('button', { expanded: true }).elements().length)
      .toBe(2);
  });

  // Regression: opening or folding a message replaced its button, and the focus fell to the page.
  test('keeps the focus on a message as it opens and folds', async () => {
    fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => contract,
    });
    const { screen } = await renderApp('/inbox/thread-a');
    const earlier = screen.getByRole('button', { name: /Première version du contrat/ });
    await expect.element(earlier).toBeVisible();
    const toggle = earlier.element();
    toggle.focus();

    await userEvent.keyboard('{Enter}');
    await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(toggle);
    await userEvent.keyboard('{Enter}');

    await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
  });
});

describe('thread pane, a conversation that changes while it is read', () => {
  // Regression: a reply that came while the conversation was open showed folded.
  test('opens a reply that comes in', async () => {
    let thread = contract;
    fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => thread,
    });
    const { screen, queryClient } = await renderApp('/inbox/thread-a');
    await expect.element(screen.getByText('Voici la version finale.')).toBeVisible();

    thread = { ...contract, messages: [...contract.messages, reply] };
    await queryClient.invalidateQueries();

    await expect.element(screen.getByText('Merci, je signe demain.')).toBeVisible();
    await expect
      .poll(() => screen.getByRole('button', { expanded: true }).elements().length)
      .toBe(2);
  });
});

describe('thread pane, when a request fails', () => {
  // Regression: a refresh failing while a thread was open replaced it with an error.
  test('keeps the open thread when a refresh fails', async () => {
    let failing = false;
    fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => (failing ? serverError() : contract),
    });
    const { screen, queryClient } = await renderApp('/inbox/thread-a');
    await expect.element(screen.getByText('Voici la version finale.')).toBeVisible();

    failing = true;
    await refreshAndFail(queryClient);

    await expect.element(screen.getByText('Voici la version finale.')).toBeVisible();
    expect(screen.getByText(/Impossible de charger ce mail/).query()).toBeNull();
  });

  test('says when the thread no longer exists', async () => {
    fakeApi({ threadPages: () => ({ threads: [], nextCursor: null }) });
    const { screen } = await renderApp('/inbox/thread-gone');

    await expect.element(screen.getByText(/Ce mail n’existe plus/)).toBeVisible();
  });
});
