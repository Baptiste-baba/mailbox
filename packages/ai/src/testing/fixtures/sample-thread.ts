import type { FittedMessage } from '../../mail-text/fit-thread.ts';

// An invented thread: no real person, address or mail.
export const SAMPLE_SUBJECT = 'Bail du local de la rue des Tanneurs';

export const SAMPLE_MESSAGES: FittedMessage[] = [
  {
    ref: 'm1',
    fromName: 'Paul Mercier',
    fromSelf: false,
    sentAt: new Date(Date.UTC(2026, 11, 7, 16, 40)),
    text: 'Bonjour,\nJe vous propose de signer le bail du local la semaine prochaine.',
    truncated: false,
  },
  {
    ref: 'm2',
    fromName: 'Camille Durand',
    fromSelf: true,
    sentAt: new Date(Date.UTC(2026, 11, 8, 8, 12)),
    text: 'Bonjour Paul,\nVolontiers. Pouvez-vous m’envoyer le projet de bail ?',
    truncated: false,
  },
  {
    ref: 'm3',
    fromName: 'Paul Mercier',
    fromSelf: false,
    sentAt: new Date(Date.UTC(2026, 11, 8, 10, 5)),
    text: 'Voici le projet de bail. Merci de me le renvoyer signé avant vendredi.',
    truncated: false,
  },
];
