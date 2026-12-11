import type { EvalCase } from '../eval-thread.ts';
import { OWNER } from './owner.ts';

// The thread of the mockup of the summaries, in December 2025 as there, when the 12th was a
// Friday. Each reply quotes the history the way a mail client does: Gmail, Outlook, Apple Mail.
// The last message comes in HTML only, with a signature.
export const MOCKUP_THREAD: EvalCase = {
  name: 'mockup-thread',
  subject: 'Contrat de mission Kestrel Studio',
  messages: [
    {
      fromName: 'Paul Mercier',
      fromSelf: false,
      sentAt: '2025-12-01T10:00:00Z',
      text: `Bonjour Alex,

Comme convenu, voici le projet de contrat pour ta mission chez Kestrel Studio. Il prévoit un paiement à 45 jours et un jour de télétravail par semaine.

Peux-tu me faire tes remarques avant jeudi ?

Bonne journée,
Paul`,
    },
    {
      fromName: OWNER,
      fromSelf: true,
      sentAt: '2025-12-02T09:30:00Z',
      text: `Bonjour Paul,

Merci pour le projet. Deux remarques : je souhaiterais un paiement à 30 jours plutôt qu'à 45, et trois jours de télétravail par semaine.

À bientôt,
Alex

Le lun. 1 déc. 2025 à 11:00, Paul Mercier <paul.mercier@kestrel.example> a
écrit :
> Bonjour Alex,
>
> Comme convenu, voici le projet de contrat pour ta mission chez Kestrel Studio.
> Peux-tu me faire tes remarques avant jeudi ?`,
    },
    {
      fromName: 'Paul Mercier',
      fromSelf: false,
      sentAt: '2025-12-04T14:00:00Z',
      text: `Bonjour Alex,

C'est d'accord pour le paiement à 30 jours. Pour le télétravail, nous proposons deux jours par semaine : l'équipe se retrouve au studio le reste du temps.

Paul

De : Alex Martin <alex.martin@studio.example>
Envoyé : mardi 2 décembre 2025 10:30
À : Paul Mercier <paul.mercier@kestrel.example>
Objet : RE: Contrat de mission Kestrel Studio

Bonjour Paul,

Merci pour le projet. Deux remarques : je souhaiterais un paiement à 30 jours plutôt qu'à 45, et trois jours de télétravail par semaine.`,
    },
    {
      fromName: OWNER,
      fromSelf: true,
      sentAt: '2025-12-05T08:45:00Z',
      text: `Va pour deux jours, ça me convient.

Alex

Envoyé de mon iPhone

Le 4 déc. 2025 à 15:00, Paul Mercier <paul.mercier@kestrel.example> a écrit :

> C'est d'accord pour le paiement à 30 jours. Pour le télétravail, nous proposons deux jours par semaine.`,
    },
    {
      fromName: 'Paul Mercier',
      fromSelf: false,
      sentAt: '2025-12-09T08:12:00Z',
      html: `<div dir="ltr"><div>Bonjour,</div><div><br></div>
<div>Voici le contrat final : j'ai intégré le paiement à 30 jours et les deux jours de télétravail par semaine.</div><div><br></div>
<div>Il nous manque ta date de démarrage. Peux-tu nous la donner et nous renvoyer le contrat signé avant vendredi 12 ? Le lancement à Stockholm est toujours prévu fin janvier, dis-nous si tu pourras venir.</div><div><br></div>
<div>Bonne journée,<br>Paul</div><div><br></div>
<div>-- <br>Paul Mercier<br>Responsable des partenariats, Kestrel Studio<br>+33 1 23 45 67 89</div></div>`,
    },
  ],
  expect: { mention: ['12 décembre', 'Stockholm'], expectedOfYou: 'some' },
};
