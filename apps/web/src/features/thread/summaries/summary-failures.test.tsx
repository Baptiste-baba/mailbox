import type { SummaryEvent } from '@mailbox/shared';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { FakeSummaryStream } from '../../../testing/fake-summary-stream.ts';
import {
  contractThread,
  openWithSummaries,
  quoteThread,
} from '../../../testing/summary-threads.ts';

const CREDIT = 'Crédit IA du mois épuisé : les résumés reviendront avec le prochain crédit.';
const CREDIT_SHORT = 'Crédit IA épuisé.';
const UNAVAILABLE = 'Résumé indisponible pour le moment.';
const creditOf = (part: 'conversation' | 'messages'): SummaryEvent => ({
  type: 'failed',
  part,
  code: 'AI_CREDIT_EXHAUSTED',
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('summaries, when the AI fails for good', () => {
  test.each([
    { first: 'the conversation', events: [creditOf('conversation'), creditOf('messages')] },
    { first: 'the messages', events: [creditOf('messages'), creditOf('conversation')] },
  ])(
    'says the credit is exhausted, once in full, with nothing to retry, $first failing first',
    async ({ events }) => {
      const { screen, stream } = await openWithSummaries(contractThread);

      for (const event of events) {
        stream.send(event);
      }
      stream.end();

      const conversation = screen.getByRole('region', { name: 'Résumé de la conversation' });
      await expect.element(conversation.getByText(CREDIT)).toBeVisible();
      const openMessage = screen.getByRole('region', { name: 'Résumé du message' });
      await expect.element(openMessage.getByText(CREDIT_SHORT, { exact: true })).toBeVisible();
      expect(screen.getByText(CREDIT).all()).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'Réessayer' }).query()).toBeNull();
      await expect
        .element(screen.getByRole('button', { name: /Première version du contrat/ }))
        .toBeVisible();
      await expect.element(screen.getByText('Voici la version finale.')).toBeVisible();
    },
  );

  test('says the API key is refused, with nothing to retry', async () => {
    const { screen, stream } = await openWithSummaries(quoteThread);

    stream.send({ type: 'failed', part: 'conversation', code: 'AI_KEY_REJECTED' });
    stream.end();

    await expect
      .element(
        screen.getByText(
          'La clé API Claude est refusée : vérifie-la dans la configuration du serveur.',
        ),
      )
      .toBeVisible();
    expect(screen.getByRole('button', { name: 'Réessayer' }).query()).toBeNull();
    await expect.element(screen.getByText('Voici le devis pour la cuisine.')).toBeVisible();
  });
});

describe('summaries, when the AI is unavailable', () => {
  test('offers to retry once the stream ended, and opens it again, the focus on the box', async () => {
    const { screen, streams, stream } = await openWithSummaries(quoteThread);
    const box = screen.getByRole('region', { name: 'Résumé', exact: true });

    stream.send({ type: 'failed', part: 'conversation', code: 'AI_UNAVAILABLE' });
    await expect.element(box.getByText(UNAVAILABLE)).toBeVisible();
    expect(box.getByRole('button', { name: 'Réessayer' }).query()).toBeNull();
    stream.end();
    await box.getByRole('button', { name: 'Réessayer' }).click();

    const reopened = await streams.opening(2);
    await expect.poll(() => box.element().textContent).toBe('Résumé');
    expect(document.activeElement).toBe(box.element());
    reopened.send({
      type: 'conversation',
      summary: 'Le devis.',
      expectedOfYou: null,
      complete: true,
    });
    await expect.element(box.getByText('Le devis.')).toBeVisible();
    await expect.element(screen.getByText('Voici le devis pour la cuisine.')).toBeVisible();
  });

  test('keeps the summary of the conversation when the messages are asked again', async () => {
    const { screen, streams, stream } = await openWithSummaries(contractThread);
    const conversation = screen.getByRole('region', { name: 'Résumé de la conversation' });
    stream.send({
      type: 'conversation',
      summary: 'Le contrat.',
      expectedOfYou: null,
      complete: true,
    });
    stream.send({ type: 'failed', part: 'messages', code: 'AI_UNAVAILABLE' });
    stream.end();
    const openMessage = screen.getByRole('region', { name: 'Résumé du message' });

    await openMessage.getByRole('button', { name: 'Réessayer' }).click();

    await streams.opening(2);
    await expect.poll(() => openMessage.element().textContent).toBe('Résumé du message');
    expect(conversation.getByText('Le contrat.').query()).not.toBeNull();
    await expect.element(conversation).toHaveAttribute('aria-busy', 'false');
  });
});

describe('summaries, when the stream stops early', () => {
  test.each([
    { how: 'ends', stop: (stream: FakeSummaryStream) => stream.end() },
    { how: 'breaks', stop: (stream: FakeSummaryStream) => stream.fail() },
  ])(
    'tells the summary unavailable when the stream $how before it is written',
    async ({ stop }) => {
      const { screen, stream } = await openWithSummaries(quoteThread);

      stream.send({ type: 'conversation', summary: 'Nadia', expectedOfYou: null, complete: false });
      stop(stream);

      await expect.element(screen.getByText(UNAVAILABLE)).toBeVisible();
      await expect.element(screen.getByRole('button', { name: 'Réessayer' })).toBeVisible();
    },
  );
});
