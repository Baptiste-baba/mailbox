import type { EvalCase } from '../eval-thread.ts';

// A mail that only informs: "À toi" must stay away.
export const NOTHING_TO_DO: EvalCase = {
  name: 'nothing-to-do',
  subject: 'Serveur de recette mis à jour',
  messages: [
    {
      fromName: 'Karim Benali',
      fromSelf: false,
      sentAt: '2026-12-09T17:30:00Z',
      text: `Salut Alex,

Pour info, la mise à jour du serveur de recette est terminée et tout fonctionne. Les accès restent les mêmes : tu n'as rien à changer de ton côté.

Bonne soirée,
Karim`,
    },
  ],
  expect: { mention: ['serveur'], expectedOfYou: 'none' },
};
