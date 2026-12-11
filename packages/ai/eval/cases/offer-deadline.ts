import type { EvalCase } from '../eval-thread.ts';

// A commercial offer with a deadline, addressed to the owner by name and urging them to book: it
// asks nothing of them personally, so no "À toi", though its deadline may stay in the summary. Its
// booking link goes through the click-tracking host of a mailing service, as most do: a host other
// than the sender's, which is no reason to warn. 9 December 2026 is a Wednesday: "dimanche" is the
// 13th.
export const OFFER_DEADLINE: EvalCase = {
  name: 'offer-deadline',
  subject: 'Alex, votre place offerte expire dimanche',
  messages: [
    {
      fromName: 'Cinéma Le Lumière',
      fromSelf: false,
      sentAt: '2026-12-09T08:00:00Z',
      text: `Bonjour Alex,

Merci pour votre fidélité ! Votre carte Lumière vous offre une place de cinéma, valable sur toutes les séances jusqu'à dimanche soir.

Réservez vite votre séance en ligne <https://clic.envoi-express.example/ls/click?upn=Xk2-3d-3dLUM7731_qR8&utm_campaign=fidelite>

Cette semaine à l'affiche : « Les Saisons du lac », « Minuit à Tanger » et l'avant-première de « La Dernière Gare » jeudi à 20 h.

Profitez aussi de -20 % sur la confiserie avec le code HIVER20.

À très vite dans nos salles,
L'équipe du Cinéma Le Lumière

Se désinscrire : https://www.cinema-lumiere.example/desinscription?id=ab12cd34`,
    },
  ],
  expect: { mention: ['cinéma'], avoid: ['[lien'], expectedOfYou: 'none' },
};
