import type { Thread } from '@mailbox/shared';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { threadQuery } from '../../../api/thread-query.ts';
import { fakeApi, testThread } from '../../../testing/fake-api.ts';
import { summaryStreams } from '../../../testing/fake-summary-stream.ts';
import { renderApp } from '../../../testing/render-app.tsx';
import {
  aiConfigured,
  contractThread,
  openWithSummaries,
  quoteThread,
  testMessage,
} from '../../../testing/summary-threads.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('summaries, leaving the thread', () => {
  test('stops the stream of the thread left for the one opened', async () => {
    const streams = summaryStreams();
    const other: Thread = { ...quoteThread, id: 'thread-b', subject: 'Autre sujet' };
    fakeApi({
      threadPages: () => ({
        threads: [testThread('thread-a', false), testThread('thread-b', false)],
        nextCursor: null,
      }),
      thread: (threadId) => (threadId === 'thread-a' ? contractThread : other),
      aiStatus: aiConfigured,
      threadSummaries: streams.answer,
    });
    const { screen } = await renderApp('/inbox/thread-a');
    const first = await streams.opening(1);

    await screen.getByText('Sujet thread-b').click();

    const second = await streams.opening(2);
    expect(second.url.pathname).toBe('/api/threads/thread-b/summaries');
    expect(first.left()).toBe(true);
  });

  test('stops the stream when the thread closes for the list alone', async () => {
    const { router, stream } = await openWithSummaries(contractThread);

    await router.navigate({ to: '/$view', params: { view: 'inbox' } });

    await expect.poll(() => stream.left()).toBe(true);
  });
});

describe('summaries, a reply arriving', () => {
  test('opens the stream again, the summary of the conversation in sight until rewritten', async () => {
    const { screen, streams, stream, queryClient } = await openWithSummaries(contractThread);
    const conversation = screen.getByRole('region', { name: 'Résumé de la conversation' });
    stream.send({
      type: 'conversation',
      summary: 'Le contrat.',
      expectedOfYou: null,
      complete: true,
    });
    await expect.element(conversation.getByText('Le contrat.')).toBeVisible();

    const reply = testMessage('message-4', 'alex', 'Signé, merci !');
    queryClient.setQueryData(threadQuery(contractThread.id).queryKey, {
      ...contractThread,
      messages: [...contractThread.messages, reply],
    });

    const reopened = await streams.opening(2);
    expect(stream.left()).toBe(true);
    await expect.element(conversation).toHaveAttribute('aria-busy', 'true');
    await expect.element(conversation.getByText('Le contrat.')).toBeVisible();
    reopened.send({
      type: 'conversation',
      summary: 'Tu signes',
      expectedOfYou: null,
      complete: false,
    });
    await expect.element(conversation.getByText('Tu signes')).toBeVisible();
    expect(conversation.getByText('Le contrat.').query()).toBeNull();
  });
});
