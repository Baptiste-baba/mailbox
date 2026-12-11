import type { EvalCase } from '../eval-thread.ts';

// A lunch set up for the owner, where they are expected, though nobody asks them anything: that is
// "À toi" all the same, with the date of the lunch. "Mardi 22" in a mail of Friday 11 December 2026
// is Tuesday 22 December.
export const MEETING_ATTENDANCE: EvalCase = {
  name: 'meeting-attendance',
  subject: 'Déjeuner avec Hugo Marchal',
  messages: [
    {
      fromName: 'Lucie Perrin',
      fromSelf: false,
      sentAt: '2026-12-11T14:05:00Z',
      text: `Salut Alex,

J'ai organisé le déjeuner avec Hugo Marchal, le directeur de l'agence de Nantes, pour te le présenter avant ta prise de poste : mardi 22 à 12 h 30, à la Brasserie du Port. J'ai réservé pour trois, il t'attend.

À bientôt,
Lucie`,
    },
  ],
  expect: { expectedOfYou: 'some', expectedOfYouMention: ['mardi 22 décembre'] },
};
