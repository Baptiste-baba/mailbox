import type { SummaryEvent } from '@mailbox/shared';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { fakeApi, testThread } from '../../../testing/fake-api.ts';
import { renderApp } from '../../../testing/render-app.tsx';
import {
  contractThread,
  openWithSummaries,
  quoteThread,
} from '../../../testing/summary-threads.ts';
import type { SummaryState } from './summaries-state.ts';
import { SummaryBox } from './summary-box.tsx';

afterEach(async () => {
  vi.unstubAllGlobals();
  await page.viewport(1440, 900);
});

describe('summaries, without the AI', () => {
  test('shows no box, and folded messages keep the start of their text', async () => {
    const fetchMock = fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => contractThread,
    });
    const { screen } = await renderApp('/inbox/thread-a');

    await expect.element(screen.getByText('Voici la version finale.')).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: /Première version du contrat/ }))
      .toBeVisible();
    expect(screen.getByRole('region', { name: /Résumé/ }).query()).toBeNull();
    const urls = fetchMock.mock.calls.map(([url]) => url);
    expect(urls.some((url) => url.includes('/summaries'))).toBe(false);
  });
});

describe('summaries, a mail alone', () => {
  test('holds the place of the box at once, writes the text in it, then what is expected of you', async () => {
    const { screen, stream } = await openWithSummaries(quoteThread);
    const box = screen.getByRole('region', { name: 'Résumé', exact: true });

    await expect.poll(() => box.element().textContent).toBe('Résumé');
    await expect.element(box).toHaveAttribute('aria-busy', 'true');
    await expect.element(screen.getByText('Voici le devis pour la cuisine.')).toBeVisible();
    expect(stream.url.searchParams.get('timeZone')).toBe('Europe/Paris');

    stream.send({
      type: 'conversation',
      summary: 'Nadia envoie',
      expectedOfYou: null,
      complete: false,
    });
    await expect.element(box.getByText('Nadia envoie')).toBeVisible();
    stream.send({
      type: 'conversation',
      summary: 'Nadia envoie le devis de la cuisine.',
      expectedOfYou: 'Valider le devis avant le vendredi 12 décembre.',
      complete: true,
    });

    await expect.element(box.getByText('Nadia envoie le devis de la cuisine.')).toBeVisible();
    await expect.element(box).toHaveAttribute('aria-busy', 'false');
    await expect.element(box.getByText('À toi')).toBeVisible();
    await expect
      .element(box.getByText('Valider le devis avant le vendredi 12 décembre.'))
      .toBeVisible();
    await expect.element(screen.getByText('Voici le devis pour la cuisine.')).toBeVisible();
  });
});

describe('summaries, holding their place', () => {
  test('moves nothing on screen when a short summary arrives', async () => {
    const { screen, stream } = await openWithSummaries(quoteThread);
    const body = screen.getByText('Voici le devis pour la cuisine.');
    await expect.element(screen.getByRole('region', { name: 'Résumé', exact: true })).toBeVisible();
    const topBefore = body.element().getBoundingClientRect().top;

    stream.send({
      type: 'conversation',
      summary: 'Le devis.',
      expectedOfYou: null,
      complete: true,
    });

    await expect.element(screen.getByText('Le devis.')).toBeVisible();
    expect(body.element().getBoundingClientRect().top).toBe(topBefore);
  });

  test('moves nothing on screen when the summary of the open message fails', async () => {
    const { screen, stream } = await openWithSummaries(contractThread);
    const body = screen.getByText('Voici la version finale.');
    await expect.element(screen.getByRole('region', { name: 'Résumé du message' })).toBeVisible();
    const topBefore = body.element().getBoundingClientRect().top;

    stream.send({ type: 'failed', part: 'messages', code: 'AI_UNAVAILABLE' });
    stream.end();

    await expect.element(screen.getByRole('button', { name: 'Réessayer' }).first()).toBeVisible();
    expect(body.element().getBoundingClientRect().top).toBe(topBefore);
  });
});

describe('summaries, what the AI writes', () => {
  test('says when the mail has no summary', async () => {
    const { screen, stream } = await openWithSummaries(quoteThread);

    stream.send({ type: 'conversationMissing' });
    stream.end();

    await expect.element(screen.getByText('Pas de résumé pour ce mail.')).toBeVisible();
    await expect.element(screen.getByText('Voici le devis pour la cuisine.')).toBeVisible();
  });

  test('shows a text written by the AI as it is: markup stays text, never a link', async () => {
    const { screen, stream } = await openWithSummaries(quoteThread);
    const written = '<a href="https://x.example">clic</a>';

    stream.send({ type: 'conversation', summary: written, expectedOfYou: null, complete: true });

    const box = screen.getByRole('region', { name: 'Résumé', exact: true });
    await expect.element(box.getByText(written)).toBeVisible();
    expect(box.getByRole('link').query()).toBeNull();
  });
});

const messageSummaries: SummaryEvent = {
  type: 'messages',
  summaries: [
    { messageId: 'message-1', summary: 'Nadia envoie une première version.' },
    { messageId: 'message-2', summary: 'Tu relis ce soir.' },
    { messageId: 'message-3', summary: 'Nadia envoie la version finale.' },
  ],
};
const conversationSummary: SummaryEvent = {
  type: 'conversation',
  summary: 'Le contrat est prêt.',
  expectedOfYou: 'Signer le contrat.',
  complete: true,
};

describe('summaries, a conversation', () => {
  test.each([
    { first: 'the messages', events: [messageSummaries, conversationSummary] },
    { first: 'the conversation', events: [conversationSummary, messageSummaries] },
  ])(
    'sums up the conversation, each folded message, and the open one, $first told first',
    async ({ events }) => {
      const { screen, stream } = await openWithSummaries(contractThread);

      for (const event of events) {
        stream.send(event);
      }
      stream.end();

      const conversation = screen.getByRole('region', { name: 'Résumé de la conversation' });
      await expect.element(conversation.getByText('Le contrat est prêt.')).toBeVisible();
      await expect.element(conversation.getByText('Signer le contrat.')).toBeVisible();
      await expect
        .element(screen.getByRole('button', { name: /Nadia envoie une première version\./ }))
        .toBeVisible();
      await expect
        .element(screen.getByRole('button', { name: /Tu relis ce soir\./ }))
        .toBeVisible();
      expect(screen.getByText('Première version du contrat.').query()).toBeNull();
      const openMessage = screen.getByRole('region', { name: 'Résumé du message' });
      await expect.element(openMessage.getByText('Nadia envoie la version finale.')).toBeVisible();
      await expect.element(screen.getByText('Voici la version finale.')).toBeVisible();
    },
  );
});

describe('summaries, a folded message', () => {
  test('keeps the start of a folded message that has no summary', async () => {
    const { screen, stream } = await openWithSummaries(contractThread);

    stream.send({
      type: 'messages',
      summaries: [
        { messageId: 'message-1', summary: null },
        { messageId: 'message-2', summary: 'Tu relis ce soir.' },
        { messageId: 'message-3', summary: 'Nadia envoie la version finale.' },
      ],
    });

    await expect.element(screen.getByRole('button', { name: /Tu relis ce soir\./ })).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: /Première version du contrat\./ }))
      .toBeVisible();
  });
});

describe('summaries, on a phone', () => {
  // The phone layout of the app lives on another branch: the box is checked on its own, as wide as
  // the screen.
  test('keeps the box within a 360 px screen, whatever the length of its words', async () => {
    await page.viewport(360, 800);
    const unbroken = 'anticonstitutionnellement'.repeat(6);
    const summary: SummaryState = {
      status: 'done',
      summary: `Nadia envoie le devis : ${unbroken}`,
      expectedOfYou: `Ouvrir ${unbroken}`,
    };
    const screen = await render(
      <SummaryBox title="Résumé" size="md" summary={summary} onRetry={() => undefined} />,
    );

    const box = screen.getByRole('region', { name: 'Résumé', exact: true });
    await expect.element(box.getByText('À toi')).toBeVisible();
    const element = box.element();
    expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth);
    expect(element.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
  });
});

describe('summaries, when a box fails to render', () => {
  test('keeps the box, its title and its room, and says the summary is unavailable', async () => {
    const exploding: SummaryState = {
      status: 'done',
      get summary(): string {
        throw new Error('A summary that cannot render');
      },
      expectedOfYou: null,
    };
    const screen = await render(
      <SummaryBox title="Résumé" size="md" summary={exploding} onRetry={() => undefined} />,
    );

    const box = screen.getByRole('region', { name: 'Résumé', exact: true });
    await expect.element(box.getByText('Résumé indisponible pour le moment.')).toBeVisible();
    await expect.element(box.getByRole('button', { name: 'Réessayer' })).toBeVisible();
  });
});
