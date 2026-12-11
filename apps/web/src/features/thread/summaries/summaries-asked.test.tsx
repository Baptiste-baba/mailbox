import type { Thread } from '@mailbox/shared';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { threadQuery } from '../../../api/thread-query.ts';
import { fakeApi, testThread } from '../../../testing/fake-api.ts';
import { summaryStreams } from '../../../testing/fake-summary-stream.ts';
import { type AppScreen, renderApp } from '../../../testing/render-app.tsx';
import {
  aiConfigured,
  contractThread,
  openWithAi,
  quoteThread,
  testMessage,
} from '../../../testing/summary-threads.ts';

const newQuote: Thread = { ...quoteThread, hasSummary: false };
const otherThread: Thread = { ...quoteThread, id: 'thread-b', subject: 'Autre sujet' };

afterEach(() => {
  vi.unstubAllGlobals();
});

const mailBox = (screen: AppScreen) => screen.getByRole('region', { name: 'Résumé', exact: true });

/**
 * Opens a thread never summarized beside another one, with the AI set up. `summarized` tells
 * whether the api has kept a summary of it since.
 */
async function openBesideAnother(summarized: () => boolean) {
  const streams = summaryStreams();
  fakeApi({
    threadPages: () => ({
      threads: [testThread('thread-a', false), testThread('thread-b', false)],
      nextCursor: null,
    }),
    thread: (threadId) =>
      threadId === 'thread-a' ? { ...newQuote, hasSummary: summarized() } : otherThread,
    aiStatus: aiConfigured,
    threadSummaries: streams.answer,
  });
  const app = await renderApp('/inbox/thread-a');
  await app.screen.getByRole('button', { name: 'Résumer' }).click();
  return { ...app, streams, asked: await streams.opening(1) };
}

/** Lets the app take in what it was just told, up to what it shows. */
function nextFrames() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

/** Leaves the open thread for the other one, then comes back to it. */
async function goAwayAndBack(screen: AppScreen) {
  await screen.getByText('Sujet thread-b').click();
  await expect.element(screen.getByRole('heading', { name: 'Autre sujet' })).toBeVisible();
  await screen.getByText('Sujet thread-a').click();
}

describe('summarize, asked until a summary is kept', () => {
  test('asks again on coming back to the thread while its summary is written', async () => {
    const { screen, streams, asked } = await openBesideAnother(() => false);

    await goAwayAndBack(screen);

    expect(asked.left()).toBe(true);
    await expect.element(mailBox(screen)).toBeVisible();
    const back = await streams.opening(3);
    expect(back.url.pathname).toBe('/api/threads/thread-a/summaries');
    expect(back.url.searchParams.get('ask')).toBe('true');
  });

  test('asks again on a retry after a failure', async () => {
    const { screen, streams } = await openWithAi(newQuote);
    await screen.getByRole('button', { name: 'Résumer' }).click();
    const asked = await streams.opening(1);

    asked.send({ type: 'failed', part: 'conversation', code: 'AI_UNAVAILABLE' });
    asked.end();
    await mailBox(screen).getByRole('button', { name: 'Réessayer' }).click();

    const retried = await streams.opening(2);
    expect(retried.url.searchParams.get('ask')).toBe('true');
  });
});

describe('summarize, asked while its summary is written', () => {
  test('asks again when a reply comes while the summary is written', async () => {
    const thread: Thread = { ...contractThread, hasSummary: false };
    const { screen, streams, queryClient } = await openWithAi(thread);
    await screen.getByRole('button', { name: 'Résumer' }).click();
    const asked = await streams.opening(1);

    const reply = testMessage('message-4', 'alex', 'Signé, merci !');
    queryClient.setQueryData(threadQuery(thread.id).queryKey, {
      ...thread,
      messages: [...thread.messages, reply],
    });

    const reopened = await streams.opening(2);
    expect(asked.left()).toBe(true);
    expect(reopened.url.searchParams.get('ask')).toBe('true');
    await expect
      .element(screen.getByRole('region', { name: 'Résumé de la conversation' }))
      .toBeVisible();
  });

  test('keeps the box when the thread, read again, still says it was never summarized', async () => {
    const { screen, asked, queryClient } = await openBesideAnother(() => false);

    await queryClient.refetchQueries(threadQuery('thread-a'));
    asked.send({ type: 'conversation', summary: 'Le devis', expectedOfYou: null, complete: false });

    await expect.element(mailBox(screen).getByText('Le devis')).toBeVisible();
    expect(asked.left()).toBe(false);
  });
});

describe('summarize, once a summary is kept', () => {
  test('follows the thread once a summary is kept: its box comes at once, without asking', async () => {
    let summarized = false;
    const { screen, streams, asked } = await openBesideAnother(() => summarized);

    asked.send({ type: 'conversation', summary: 'Le devis.', expectedOfYou: null, complete: true });
    summarized = true;
    await expect.element(mailBox(screen).getByText('Le devis.')).toBeVisible();
    expect(asked.left()).toBe(false);
    await goAwayAndBack(screen);

    await expect.element(mailBox(screen)).toBeVisible();
    const back = await streams.opening(3);
    expect(back.url.pathname).toBe('/api/threads/thread-a/summaries');
    expect(back.url.searchParams.has('ask')).toBe(false);
  });

  test('keeps the summary on screen, and its stream, when the thread read late says otherwise', async () => {
    const { screen, asked, queryClient } = await openBesideAnother(() => false);
    asked.send({ type: 'conversation', summary: 'Le devis.', expectedOfYou: null, complete: true });
    await expect.element(mailBox(screen).getByText('Le devis.')).toBeVisible();

    await nextFrames();

    // Read before the summary was kept, the thread comes back after it.
    await queryClient.refetchQueries(threadQuery('thread-a'));
    await nextFrames();

    await expect.element(mailBox(screen).getByText('Le devis.')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Résumer' })).toBeDisabled();
    expect(asked.left()).toBe(false);
  });
});
