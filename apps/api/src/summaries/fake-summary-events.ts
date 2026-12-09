import type { SummaryEvent, Thread } from '@mailbox/shared';

/** Stand-in for the summaries Claude will write: the shape of the stream, not its content. */
export function fakeSummaryEvents(thread: Thread): SummaryEvent[] {
  const summary = `Résumé factice de « ${thread.subject} ».`;
  return [
    { type: 'conversation', summary: 'Résumé', expectedOfYou: null, complete: false },
    { type: 'conversation', summary: summary.slice(0, 20), expectedOfYou: null, complete: false },
    { type: 'conversation', summary, expectedOfYou: 'Répondre au devis.', complete: true },
    {
      type: 'messages',
      summaries: thread.messages.map((entry, index) => ({
        messageId: entry.id,
        summary: `Résumé factice du message ${index + 1}.`,
      })),
    },
  ];
}
