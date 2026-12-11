import type { SummaryEvent, Thread } from '@mailbox/shared';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { aiStatusQuery } from '../../../api/ai-status-query.ts';
import { fakeApi, requestsTo, testThread } from '../../../testing/fake-api.ts';
import type { AppScreen } from '../../../testing/render-app.tsx';
import { renderApp } from '../../../testing/render-app.tsx';
import {
  contractThread,
  openWithAi,
  openWithSummaries,
  quoteThread,
  testMessage,
} from '../../../testing/summary-threads.ts';
import { emulateTouchScreen, smallTouchTargets } from '../../../testing/touch-screen.ts';

const SUMMARIES_PATH = '/api/threads/thread-a/summaries';
const newQuote: Thread = { ...quoteThread, hasSummary: false };
const newContract: Thread = { ...contractThread, hasSummary: false };

afterEach(async () => {
  vi.unstubAllGlobals();
  await emulateTouchScreen(false);
  await page.viewport(1440, 900);
});

const summarizeButton = (screen: AppScreen) => screen.getByRole('button', { name: 'Résumer' });
const mailBox = (screen: AppScreen) => screen.getByRole('region', { name: 'Résumé', exact: true });

describe('summarize, without the AI', () => {
  test('offers no « Résumer »', async () => {
    fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => newQuote,
    });
    const { screen, queryClient } = await renderApp('/inbox/thread-a');

    await expect.element(screen.getByText('Voici le devis pour la cuisine.')).toBeVisible();
    await expect
      .poll(() => queryClient.getQueryState(aiStatusQuery.queryKey)?.status)
      .toBe('success');
    await expect.element(screen.getByRole('button', { name: 'Archiver' })).toBeVisible();
    expect(summarizeButton(screen).query()).toBeNull();
  });
});

describe('summarize, a thread never summarized', () => {
  test('shows no box and asks for nothing: folded messages keep the start of their text', async () => {
    const { screen, fetchMock } = await openWithAi(newContract);

    await expect.element(summarizeButton(screen)).toBeEnabled();
    await expect.element(screen.getByText('Voici la version finale.')).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: /Première version du contrat\./ }))
      .toBeVisible();
    expect(screen.getByRole('region', { name: /Résumé/ }).query()).toBeNull();
    expect(requestsTo(fetchMock, SUMMARIES_PATH)).toBe(0);
  });
});

describe('summarize, asking', () => {
  test.each([
    { how: 'a click on « Résumer »', ask: (screen: AppScreen) => summarizeButton(screen).click() },
    { how: 'S', ask: () => userEvent.keyboard('s') },
  ])('asks for its summary on $how, in its box at once, then writes it', async ({ ask }) => {
    const { screen, streams } = await openWithAi(newQuote);
    await expect.element(summarizeButton(screen)).toBeEnabled();

    await ask(screen);

    const box = mailBox(screen);
    await expect.element(box).toHaveAttribute('aria-busy', 'true');
    const stream = await streams.opening(1);
    expect(stream.url.searchParams.get('ask')).toBe('true');
    stream.send({
      type: 'conversation',
      summary: 'Le devis.',
      expectedOfYou: null,
      complete: true,
    });
    await expect.element(box.getByText('Le devis.')).toBeVisible();
    await expect.element(screen.getByText('Voici le devis pour la cuisine.')).toBeVisible();
  });
});

describe('summarize, the button', () => {
  test.each([
    {
      outcome: 'written',
      event: { type: 'conversation', summary: 'Le devis.', expectedOfYou: null, complete: true },
      shows: 'Le devis.',
    },
    {
      outcome: 'failed',
      event: { type: 'failed', part: 'conversation', code: 'AI_CREDIT_EXHAUSTED' },
      shows: /Crédit IA du mois épuisé/,
    },
  ] satisfies { outcome: string; event: SummaryEvent; shows: string | RegExp }[])(
    'greys « Résumer » out once the box is there, waiting, then $outcome',
    async ({ event, shows }) => {
      const { screen, streams } = await openWithAi(newQuote);

      await summarizeButton(screen).click();

      await expect.element(summarizeButton(screen)).toBeDisabled();
      const stream = await streams.opening(1);
      stream.send(event);
      stream.end();
      await expect.element(mailBox(screen).getByText(shows)).toBeVisible();
      await expect.element(summarizeButton(screen)).toBeDisabled();
    },
  );
});

describe('summarize, asking again', () => {
  test('starts from lines in waiting, never from what an earlier stream left', async () => {
    const { screen, streams, stream } = await openWithSummaries(quoteThread);
    stream.send({ type: 'notRequested' });
    stream.end();
    await expect.element(summarizeButton(screen)).toBeEnabled();
    const shown: string[] = [];
    // Every text put on screen, even for one frame: a node replaced at once is still recorded.
    const observer = new MutationObserver((records) => {
      for (const { addedNodes, removedNodes } of records) {
        shown.push(...[...addedNodes, ...removedNodes].map((node) => node.textContent ?? ''));
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    await summarizeButton(screen).click();

    await streams.opening(2);
    await expect.poll(() => mailBox(screen).element().textContent).toBe('Résumé');
    observer.disconnect();
    expect(shown.filter((text) => text.includes('indisponible'))).toEqual([]);
  });
});

describe('summarize, the focus', () => {
  test('goes from « Résumer », pressed with Enter, to the box it brings', async () => {
    const { screen } = await openWithAi(newQuote);
    await expect.element(summarizeButton(screen)).toBeEnabled();
    summarizeButton(screen).element().focus();

    await userEvent.keyboard('{Enter}');

    await expect.poll(() => document.activeElement).toBe(mailBox(screen).element());
  });

  test('brings the box into view when asked for from the foot of a long mail', async () => {
    const long = 'Une ligne du devis.\n\n'.repeat(120);
    const { screen } = await openWithAi({
      ...newQuote,
      messages: [testMessage('message-q', 'nadia', `${long}Fin du devis.`)],
    });
    await expect.element(summarizeButton(screen)).toBeEnabled();
    const pane = screen.getByRole('article').element().parentElement ?? document.body;
    pane.scrollTop = pane.scrollHeight;
    await expect.element(screen.getByText('Fin du devis.')).toBeInViewport();

    await userEvent.keyboard('s');

    const box = mailBox(screen);
    await expect.poll(() => document.activeElement).toBe(box.element());
    await expect.element(box).toBeInViewport({ ratio: 1 });
  });
});

describe('summarize, a thread followed', () => {
  test('holds the box from the opening and reads its summary without asking, « Résumer » greyed out', async () => {
    const { screen, stream } = await openWithSummaries(quoteThread);

    await expect.element(mailBox(screen)).toHaveAttribute('aria-busy', 'true');
    expect(stream.url.searchParams.has('ask')).toBe(false);
    await expect.element(summarizeButton(screen)).toBeDisabled();
  });

  test('takes the box away when the api says its summary was not asked for', async () => {
    const { screen, stream } = await openWithSummaries(quoteThread);
    await expect.element(mailBox(screen)).toBeVisible();

    stream.send({ type: 'notRequested' });
    stream.end();

    await expect.element(mailBox(screen)).not.toBeInTheDocument();
    await expect.element(summarizeButton(screen)).toBeEnabled();
    await expect.element(screen.getByText('Voici le devis pour la cuisine.')).toBeVisible();
  });
});

describe('summarize, on a phone', () => {
  test('offers « Résumer » in full view, at a finger’s size', async () => {
    await emulateTouchScreen(true);
    await page.viewport(360, 780);
    const { screen } = await openWithAi(newQuote);

    const button = summarizeButton(screen);
    await expect.element(button).toBeVisible();
    expect(button.element().getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
    expect(await smallTouchTargets()).toEqual([]);
  });

  test('offers « Résumer » turned sideways too, the reply still in full view', async () => {
    await emulateTouchScreen(true);
    await page.viewport(780, 360);
    const { screen } = await openWithAi(newQuote);

    const button = summarizeButton(screen);
    await expect.element(button).toBeVisible();
    const reply = screen.getByRole('button', { name: 'Répondre', exact: true });
    expect(button.element().getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
    expect(reply.element().getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
    expect(await smallTouchTargets()).toEqual([]);
  });
});
