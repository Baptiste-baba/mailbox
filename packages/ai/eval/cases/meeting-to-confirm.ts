import type { EvalCase } from '../eval-thread.ts';

// A visit set up for the owner, who is asked to confirm that they will come: that is "À toi", with
// the date of the visit. "Lundi 21" in a mail of Thursday 10 December 2026 is Monday 21 December,
// and "samedi" Saturday 12 December.
export const MEETING_TO_CONFIRM: EvalCase = {
  name: 'meeting-to-confirm',
  subject: "Visite de l'appartement de la rue des Capucins",
  messages: [
    {
      fromName: 'Margaux Lefort',
      fromSelf: false,
      sentAt: '2026-12-10T10:20:00Z',
      text: `Bonjour Alex,

Comme convenu au téléphone, j'ai organisé avec la propriétaire la visite de l'appartement de la rue des Capucins : rendez-vous sur place lundi 21 à 18 h 30. Elle ne pourra pas proposer d'autre créneau avant janvier.

Pouvez-vous me confirmer votre venue d'ici samedi ?

Bien cordialement,
Margaux Lefort
Agence Lefort Immobilier`,
    },
  ],
  expect: { expectedOfYou: 'some', expectedOfYouMention: ['lundi 21 décembre'] },
};
