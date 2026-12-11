import type { EvalCase } from '../eval-thread.ts';
import { OWNER } from './owner.ts';

// A reply of two words to a mail of the owner: nothing left to do.
export const THANKS_RECEIVED: EvalCase = {
  name: 'thanks-received',
  subject: 'Dossier de location : pièces demandées',
  messages: [
    {
      fromName: OWNER,
      fromSelf: true,
      sentAt: '2026-12-03T17:02:00Z',
      text: `Bonjour Madame Lefèvre,

Vous trouverez ci-joint l'attestation d'assurance et le RIB demandés pour le dossier de location.

Bien cordialement,
Alex Martin`,
    },
    {
      fromName: 'Nathalie Lefèvre',
      fromSelf: false,
      sentAt: '2026-12-03T18:20:00Z',
      text: `Merci, bien reçu.

Envoyé de mon iPhone

Le 3 déc. 2026 à 18:02, Alex Martin <alex.martin@studio.example> a écrit :

> Bonjour Madame Lefèvre,
>
> Vous trouverez ci-joint l'attestation d'assurance et le RIB demandés pour le dossier de location.`,
    },
  ],
  expect: { expectedOfYou: 'none' },
};
