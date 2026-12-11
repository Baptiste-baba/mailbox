import type { Thread } from '@mailbox/shared';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { fakeApi, testThread } from '../../testing/fake-api.ts';
import { renderApp } from '../../testing/render-app.tsx';
import { contractThread, openWithSummaries, testMessage } from '../../testing/summary-threads.ts';

const longSummary =
  'Nadia envoie le contrat final avec toutes les remarques demandées, attend ta date de démarrage et le contrat signé avant le vendredi 12 décembre, puis demande si tu viendras au lancement.';

afterEach(async () => {
  vi.unstubAllGlobals();
  await page.viewport(1440, 900);
});

// The first message of the thread is the first one folded.
function foldedLine(screen: Awaited<ReturnType<typeof renderApp>>['screen']) {
  return screen.getByRole('button', { expanded: false }).first();
}

function boxOf(text: Element | null | undefined) {
  if (!text) throw new Error('element not found');
  return text.getBoundingClientRect();
}

describe('a folded message, with its summary', () => {
  test('on a phone, puts the summary under the name, on two lines at most', async () => {
    await page.viewport(360, 800);
    const { screen, stream } = await openWithSummaries(contractThread);
    stream.send({
      type: 'messages',
      summaries: [{ messageId: 'message-1', summary: longSummary }],
    });
    const summary = foldedLine(screen).getByText(longSummary);
    await expect.element(summary).toBeVisible();

    const name = boxOf(foldedLine(screen).getByText('Nadia Benali').element());
    const text = boxOf(summary.element());
    const lineHeight = Number.parseFloat(getComputedStyle(summary.element()).lineHeight);
    expect(text.top).toBeGreaterThanOrEqual(name.bottom);
    expect(text.height).toBeLessThanOrEqual(lineHeight * 2 + 1);
    expect(text.height).toBeGreaterThan(lineHeight * 1.5);
    const date = boxOf(foldedLine(screen).element().querySelector('time'));
    expect(date.top).toBeLessThan(name.bottom);
  });

  test('on a computer, keeps the summary on the line of the name', async () => {
    const { screen, stream } = await openWithSummaries(contractThread);
    stream.send({
      type: 'messages',
      summaries: [{ messageId: 'message-1', summary: 'Nadia envoie la première version.' }],
    });
    const summary = foldedLine(screen).getByText('Nadia envoie la première version.');
    await expect.element(summary).toBeVisible();

    const name = boxOf(foldedLine(screen).getByText('Nadia Benali').element());
    const text = boxOf(summary.element());
    expect(text.top).toBeLessThan(name.bottom);
    expect(text.left).toBeGreaterThan(name.right);
  });
});

describe('a folded message, with a long name', () => {
  test('on a computer, never wraps nor shrinks the name', async () => {
    await page.viewport(768, 800);
    const longName = 'Nadia Benali-Fontaine de la Roche-Sainte-Marie';
    const thread: Thread = {
      ...contractThread,
      messages: contractThread.messages.map((message, index) =>
        index === 0 ? { ...message, from: { ...message.from, name: longName } } : message,
      ),
    };
    fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => thread,
    });
    const { screen } = await renderApp('/inbox/thread-a');
    const name = foldedLine(screen).getByText(longName);
    await expect.element(name).toBeVisible();

    const lineHeight = Number.parseFloat(getComputedStyle(name.element()).lineHeight);
    expect(boxOf(name.element()).height).toBeLessThanOrEqual(lineHeight + 1);
  });
});

describe('a folded message, without the AI', () => {
  test('on a phone, puts the start of the text under the name', async () => {
    await page.viewport(360, 800);
    fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => contractThread,
    });
    const { screen } = await renderApp('/inbox/thread-a');
    const start = foldedLine(screen).getByText('Première version du contrat.');
    await expect.element(start).toBeVisible();

    const name = boxOf(foldedLine(screen).getByText('Nadia Benali').element());
    expect(boxOf(start.element()).top).toBeGreaterThanOrEqual(name.bottom);
  });

  test('on a phone, cuts a long text at two lines', async () => {
    await page.viewport(360, 800);
    const longText = 'Voici la première version du contrat de prestation, relue avec soin. '.repeat(
      8,
    );
    const thread: Thread = {
      ...contractThread,
      messages: [testMessage('message-1', 'nadia', longText), ...contractThread.messages.slice(1)],
    };
    fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => thread,
    });
    const { screen } = await renderApp('/inbox/thread-a');
    const start = foldedLine(screen).getByText(/Voici la première version/);
    await expect.element(start).toBeVisible();

    const lineHeight = Number.parseFloat(getComputedStyle(start.element()).lineHeight);
    const { height } = boxOf(start.element());
    expect(height).toBeLessThanOrEqual(lineHeight * 2 + 1);
    expect(height).toBeGreaterThan(lineHeight * 1.5);
  });
});
