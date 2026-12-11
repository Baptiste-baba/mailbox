import type { EvalCase } from '../eval-thread.ts';

// A request with a relative deadline: "avant demain" in a mail of Monday 7 December must become
// Tuesday 8 December in the summary.
export const DEADLINE_TOMORROW: EvalCase = {
  name: 'deadline-tomorrow',
  subject: 'Devis pour la rénovation de la salle de bain',
  messages: [
    {
      fromName: 'Sophie Garnier',
      fromSelf: false,
      sentAt: '2026-12-07T09:15:00Z',
      text: `Bonjour,

Suite à notre visite de jeudi, voici le devis pour la rénovation de votre salle de bain : 8 450 € TTC, pour trois semaines de travaux à partir du lundi 4 janvier.

Pourriez-vous me le renvoyer signé avant demain midi ? Sans votre accord, je ne pourrai pas réserver l'équipe pour janvier.

Bien cordialement,
Sophie Garnier
Atelier Garnier Rénovation`,
    },
  ],
  expect: { mention: ['mardi 8 décembre'], expectedOfYou: 'some' },
};
