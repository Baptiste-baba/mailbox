import { stripInvisibleCharacters } from './strip-invisible-characters.ts';

// Stands for a sender who gave no name: Claude then speaks of them without naming them.
const UNNAMED_SENDER = '(sans nom)';

/**
 * The name of a sender as Claude reads it, without the characters a reader never sees. Never an
 * address: it tells Claude nothing a name does not, and is not needed to summarize. A display name
 * that holds one keeps its other words.
 */
export function prepareSenderName(displayName: string): string {
  const words = stripInvisibleCharacters(displayName)
    .split(/\s+/)
    .filter((word) => word !== '' && !word.includes('@'));
  return words.length === 0 ? UNNAMED_SENDER : words.join(' ');
}
