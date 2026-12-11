import { OWNER } from './cases/owner.ts';
import type { EvalThread, Expectations } from './eval-thread.ts';

// How models word an "À toi" that says there is nothing to do or to answer, which should then not
// be written.
const NOTHING_TO_DO = [
  'rien à faire',
  "rien d'obligatoire",
  'rien de particulier',
  "rien n'est attendu",
  "rien n'est demandé",
  'aucune action',
  'aucune démarche',
  "pas d'action",
  'aucune réponse attendue',
  'aucune réponse nécessaire',
  'aucune réponse requise',
  'pas de réponse attendue',
  'pas de réponse nécessaire',
  'pas besoin de répondre',
];

// A word of a name that other words cannot share: capitalized, of three letters at least, unlike
// "de" or "La" in "Anne de La Fontaine".
const NAME_WORD = /^\p{Lu}\p{L}{2,}$/u;

// The pronouns an infinitive can follow: "Te rendre…", "S'inscrire…", "La rappeler…".
const PRONOUNS_BEFORE_VERB = new Set([
  'se',
  's',
  'te',
  't',
  'lui',
  'leur',
  'le',
  'la',
  'l',
  'les',
  'y',
  'en',
]);
// The endings of French infinitives: -er, -ir (and -oir), -re.
const INFINITIVE_ENDING = /(?:er|ir|re)$/;
// After a name, a pronoun says who asks: "Claire te demande…", "Pierre t'a demandé…".
const PRONOUNS_AFTER_NAME = new Set(['te', 't']);

// The words of a text, lower case, between single spaces: a wording is then found whole, "IA" in
// "l’IA" but not in "via", whatever the apostrophes and spaces Claude writes.
function spacedWords(text: string): string {
  const words = text.toLocaleLowerCase('fr').split(/[^\p{L}\p{N}]+/u);
  return ` ${words.filter((word) => word !== '').join(' ')} `;
}

/** Whether a text holds a wording as whole words, case, spaces and apostrophes aside. */
export function holdsWording(text: string, wording: string): boolean {
  return spacedWords(text).includes(spacedWords(wording));
}

/**
 * Whether a text starts with a verb in the infinitive, after a pronoun or not. A heuristic on the
 * ending of its first word, so that it errs on these: a noun or a name that ends as an infinitive
 * passes, after an article or not ("Dossier…", "Le dossier…", "L'offre…", "Claire attend…"),
 * unless "te" or "t'" follows it ("Claire te demande…"); an infinitive after "ne pas" fails.
 */
export function startsWithInfinitive(text: string): boolean {
  const words = text
    .toLocaleLowerCase('fr')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');
  const start = PRONOUNS_BEFORE_VERB.has(words[0] ?? '') ? 1 : 0;
  const verb = words[start];
  if (verb === undefined || PRONOUNS_AFTER_NAME.has(words[start + 1] ?? '')) return false;
  return INFINITIVE_ENDING.test(verb);
}

/** The wordings by which a text says there is nothing to do. */
export function nothingToDoWordings(text: string): string[] {
  return NOTHING_TO_DO.filter((wording) => holdsWording(text, wording));
}

/** The names the owner goes by: that of the invented cases, or those they wrote a sampled thread under. */
export function ownerNamesOf(thread: EvalThread, expect: Expectations | null): string[] {
  if (expect !== null) return [OWNER];
  const own = thread.messages.filter((message) => message.fromSelf);
  return [...new Set(own.map((message) => message.fromName))];
}

/** Whether a text names the owner, whom a summary only calls "tu", by a word of one of their names. */
export function namesOwner(text: string, ownerNames: string[]): boolean {
  const words = ownerNames.flatMap((name) => name.split(/[^\p{L}\p{N}]+/u));
  return words.filter((word) => NAME_WORD.test(word)).some((word) => holdsWording(text, word));
}
