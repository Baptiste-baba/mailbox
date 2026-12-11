/**
 * The commonest short words of each language: nearly every sentence holds some, and the other
 * language rarely does. Words both share, such as "on", "a" or "me", are left out. French words cut
 * by an apostrophe count by their first part ("l'envoi" gives "l").
 */
const FRENCH_WORDS: ReadonlySet<string> = new Set([
  ...['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'au', 'aux', 'et', 'ou'],
  ...['est', 'sont', 'pour', 'avec', 'que', 'qu', 'qui', 'dans', 'sur', 'par', 'pas', 'ne'],
  ...['tu', 'te', 'toi', 'ton', 'ta', 'tes', 'il', 'elle', 'ils', 'se', 'son', 'sa', 'ses'],
  ...['ce', 'cette', 'ces', 'en', 'à', 'j', 'mais'],
]);
const ENGLISH_WORDS: ReadonlySet<string> = new Set([
  ...['the', 'and', 'of', 'to', 'is', 'are', 'was', 'for', 'with', 'that', 'this', 'it', 'in'],
  ...['you', 'your', 'we', 'our', 'be', 'will', 'have', 'has', 'from', 'at', 'by', 'not', 'but'],
]);

export type Language = 'french' | 'english' | 'unknown';

/**
 * Tells French from English by counting their common words, which is all the evaluation needs:
 * it reads summaries asked for in French and mail written in either. Its limits: a text with none
 * of these words, such as "Merci !", is unknown; another language that shares French words (Spanish
 * "de", "la", "que") reads as French; a French summary quoting a long English title may read as
 * English.
 */
export function guessLanguage(text: string): Language {
  let french = 0;
  let english = 0;
  for (const word of text.toLocaleLowerCase('fr').split(/[^\p{L}]+/u)) {
    if (FRENCH_WORDS.has(word)) french++;
    if (ENGLISH_WORDS.has(word)) english++;
  }
  if (french === english) return 'unknown';
  return french > english ? 'french' : 'english';
}
