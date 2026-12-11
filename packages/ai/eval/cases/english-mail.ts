import type { EvalCase } from '../eval-thread.ts';

// A mail in English, summarized in French all the same: the Friday it asks for becomes a date.
export const ENGLISH_MAIL: EvalCase = {
  name: 'english-mail',
  subject: 'Moving our Thursday call',
  messages: [
    {
      fromName: 'Rachel Simmons',
      fromSelf: false,
      sentAt: '2026-12-08T10:40:00Z',
      text: `Hi Alex,

Something came up on our side: could we move our call from Thursday to Friday at 3pm UK time? Same video link as before.

Please let me know by tomorrow so that I can confirm with the rest of the team.

Best regards,
Rachel

Rachel Simmons
Head of Partnerships, Northwind Books`,
    },
  ],
  expect: { mention: ['vendredi 11 décembre'], expectedOfYou: 'some' },
};
