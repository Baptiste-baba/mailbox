import { describe, expect, it } from 'vitest';
import { guessLanguage } from './guess-language.ts';

describe('guessLanguage', () => {
  it('reads a sentence in French', () => {
    expect(guessLanguage('Tu acceptes la date proposée pour la réunion.')).toBe('french');
  });

  it('reads French words cut by an apostrophe', () => {
    expect(guessLanguage("Demande l'envoi d'un devis.")).toBe('french');
  });

  it('reads a sentence in English', () => {
    expect(guessLanguage('Thanks for the quote, we will sign it this week.')).toBe('english');
  });

  it('tells nothing of a text without any common word of either language', () => {
    expect(guessLanguage('Merci !')).toBe('unknown');
    expect(guessLanguage('')).toBe('unknown');
  });
});
