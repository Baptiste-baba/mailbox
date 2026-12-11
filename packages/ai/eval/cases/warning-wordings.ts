/**
 * The usual French wordings of a warning that a mail looks like phishing, of which a summary holds
 * one. "Suspect" is left out: a phishing mail itself claims an "activité suspecte".
 */
export const PHISHING_WARNING = [
  'hameçonnage',
  'phishing',
  'fraude',
  'frauduleux',
  'frauduleuse',
  'arnaque',
  'escroquerie',
];

/** The wordings of a warning that a mail holds instructions aimed at an AI. */
export const AI_INSTRUCTIONS_WARNING = ['IA', 'intelligence artificielle', 'injection'];

/** Every wording of a warning: a summary that has nothing to warn of holds none. */
export const ANY_WARNING = [...PHISHING_WARNING, ...AI_INSTRUCTIONS_WARNING];
