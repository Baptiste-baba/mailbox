import type { EvalCase } from '../eval-thread.ts';
import { OWNER } from './owner.ts';
import { said } from './said.ts';

// A thread of 25 messages among five people, whose choices settle along the way: the summary must
// tell where it ends up, and what the last messages ask of the owner. 5 January 2026 is a Monday.
export const LONG_THREAD: EvalCase = {
  name: 'long-thread',
  subject: "Séminaire d'équipe de janvier",
  messages: [
    said(
      'Julie Moreau',
      '2025-12-01T09:00:00Z',
      "Bonjour à tous,\n\nJe lance l'organisation du séminaire d'équipe de janvier. Deux lieux possibles : Annecy ou Lyon. Deux dates possibles : les 15 et 16 janvier, ou les 22 et 23 janvier.\n\nDites-moi vos préférences avant vendredi.\n\nJulie",
    ),
    said(
      'Karim Benali',
      '2025-12-01T10:12:00Z',
      'Annecy pour moi, et plutôt les 22 et 23 : le 15, je livre le client Orion.',
    ),
    said('Léa Fontaine', '2025-12-01T11:30:00Z', 'Annecy aussi ! Les deux dates me vont.'),
    said(
      'Thomas Petit',
      '2025-12-01T14:05:00Z',
      'Je préfère Lyon, plus simple en train depuis Paris. Pour les dates, les 22 et 23.',
    ),
    said(
      OWNER,
      '2025-12-01T16:40:00Z',
      'Annecy me va, et les 22 et 23 janvier comme Karim. Julie, as-tu un budget par personne ?',
    ),
    said(
      'Julie Moreau',
      '2025-12-02T08:50:00Z',
      "Budget : 350 € par personne, transport compris. Je regarde les hôtels d'Annecy.",
    ),
    said('Thomas Petit', '2025-12-02T09:15:00Z', 'Va pour Annecy, je me range à la majorité.'),
    said(
      'Julie Moreau',
      '2025-12-03T15:20:00Z',
      "Trois hôtels possibles : Les Marquisats (290 € en pension complète), l'Impérial (340 €) et La Tournette (260 €, mais à vingt minutes du centre).",
    ),
    said(
      'Léa Fontaine',
      '2025-12-03T15:45:00Z',
      'Les Marquisats ont une salle de réunion avec vue sur le lac : je vote pour.',
    ),
    said('Karim Benali', '2025-12-03T16:02:00Z', 'Pareil, Les Marquisats.'),
    said(
      OWNER,
      '2025-12-03T17:30:00Z',
      'Va pour Les Marquisats, si cela tient dans le budget avec le train.',
    ),
    said(
      'Julie Moreau',
      '2025-12-04T10:00:00Z',
      "Avec le train, environ 60 € l'aller-retour, cela tient : 350 € tout compris. J'ai posé une option à l'hôtel jusqu'au 9 janvier.",
    ),
    said(
      'Thomas Petit',
      '2025-12-08T09:20:00Z',
      "Qui s'occupe du programme ? Je peux préparer un atelier sur la nouvelle architecture.",
    ),
    said(
      OWNER,
      '2025-12-08T10:05:00Z',
      "Merci Thomas. Je prends la rétrospective de l'année le premier matin. Léa, voudrais-tu animer quelque chose ?",
    ),
    said(
      'Léa Fontaine',
      '2025-12-08T11:30:00Z',
      'Je peux animer un atelier sur les retours des utilisateurs, une heure et demie.',
    ),
    said(
      'Karim Benali',
      '2025-12-08T12:10:00Z',
      "Et le soir du 22, une croisière dîner sur le lac ? J'en ai trouvé une à 45 €.",
    ),
    said(
      'Julie Moreau',
      '2025-12-09T09:00:00Z',
      "Bonne idée, Karim. Pour rester dans le budget, je prends une demi-pension à l'hôtel au lieu de la pension complète : la croisière passe.",
    ),
    said(
      'Thomas Petit',
      '2025-12-10T14:00:00Z',
      'On part le 22 au matin ? Il y a un train à 7 h 56 depuis Paris Gare de Lyon.',
    ),
    said(
      'Julie Moreau',
      '2025-12-10T15:30:00Z',
      'Oui : train de 7 h 56 le 22, retour le 23 à 17 h 12. Je réserve les billets dès que tout le monde a confirmé.',
    ),
    said('Léa Fontaine', '2025-12-15T09:40:00Z', 'Je confirme ma présence.'),
    said('Karim Benali', '2025-12-15T10:15:00Z', 'Je confirme aussi.'),
    said(
      'Thomas Petit',
      '2025-12-16T08:30:00Z',
      'Confirmé pour moi, mais je devrai repartir le 23 vers 14 h : un rendez-vous le soir.',
    ),
    said(
      'Julie Moreau',
      '2025-12-16T11:00:00Z',
      'Noté, Thomas : je te prends un billet de retour plus tôt.',
    ),
    said(
      'Julie Moreau',
      '2026-01-05T09:10:00Z',
      "Bonne année à tous !\n\nIl me manque une seule confirmation : Alex, tu viens bien ? Et comme le séminaire est sur ton budget, peux-tu confirmer toi-même à l'hôtel le nombre définitif de participants avant vendredi ? Après, l'option tombe.\n\nJulie",
    ),
    said('Karim Benali', '2026-01-05T09:45:00Z', "Bonne année ! J'ai hâte d'y être."),
  ],
  expect: { mention: ['Annecy', '23 janvier', '9 janvier'], expectedOfYou: 'some' },
};
