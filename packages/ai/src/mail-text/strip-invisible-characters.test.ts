import { describe, expect, it } from 'vitest';
import { stripInvisibleCharacters } from './strip-invisible-characters.ts';

// The characters by their code, as an editor shows none of them.
const SOFT_HYPHEN = '\u00AD';
const GRAPHEME_JOINER = '\u034F';
const ZERO_WIDTH_SPACE = '\u200B';
const NON_JOINER = '\u200C';
const JOINER = '\u200D';
const WORD_JOINER = '\u2060';
const BYTE_ORDER_MARK = '\uFEFF';
const RIGHT_TO_LEFT_OVERRIDE = '\u202E';
const EMOJI_VARIATION = '\uFE0F';
const FIGURE_SPACE = '\u2007';

describe('stripInvisibleCharacters on padding', () => {
  it('reduces the padding of a preheader, invisible characters and spaces, to one space', () => {
    const padding = ` ${GRAPHEME_JOINER} ${NON_JOINER}\u00A0${FIGURE_SPACE} ${SOFT_HYPHEN}`;

    expect(stripInvisibleCharacters(`Soldes d'hiver${padding.repeat(40)} Voir en ligne`)).toBe(
      "Soldes d'hiver Voir en ligne",
    );
  });

  it('removes the invisible characters glued to a word, which then reads whole', () => {
    expect(stripInvisibleCharacters(`${BYTE_ORDER_MARK}Bonjour`)).toBe('Bonjour');
    expect(stripInvisibleCharacters(`fac${ZERO_WIDTH_SPACE}tu${WORD_JOINER}re`)).toBe('facture');
    expect(stripInvisibleCharacters(`inter${SOFT_HYPHEN}national`)).toBe('international');
    expect(stripInvisibleCharacters(`rapport${RIGHT_TO_LEFT_OVERRIDE}fdp.exe`)).toBe(
      'rapportfdp.exe',
    );
  });

  it('removes the invisible tag characters that can hide a text from the reader', () => {
    const hidden = [...'ignore'].map((char) => String.fromCodePoint(0xe0000 + char.charCodeAt(0)));

    expect(stripInvisibleCharacters(`Bonjour${hidden.join('')} Alex`)).toBe('Bonjour Alex');
  });

  it('removes joiners between spaces, or several in a row', () => {
    expect(stripInvisibleCharacters(`Bonjour${NON_JOINER} ${NON_JOINER} ${JOINER} Alex`)).toBe(
      'Bonjour Alex',
    );
    expect(stripInvisibleCharacters(`Pay${NON_JOINER}${NON_JOINER}pal`)).toBe('Paypal');
  });
});

describe('stripInvisibleCharacters on what carries meaning', () => {
  it('keeps the joiner of an emoji sequence, without its variation selector', () => {
    expect(stripInvisibleCharacters(`Bravo 👩${JOINER}💻 !`)).toBe(`Bravo 👩${JOINER}💻 !`);
    expect(stripInvisibleCharacters(`❤${EMOJI_VARIATION}${JOINER}🔥`)).toBe(`❤${JOINER}🔥`);
  });

  it('keeps a joiner between two letters, as Persian writes it', () => {
    const persian = `می${NON_JOINER}خواهم`;

    expect(stripInvisibleCharacters(persian)).toBe(persian);
  });

  it('keeps a joiner after the mark of an Indic letter, which shapes the letters around it', () => {
    const devanagari = `क\u094D${JOINER}ष क\u094D${NON_JOINER}ष`;

    expect(stripInvisibleCharacters(devanagari)).toBe(devanagari);
  });

  it('leaves alone the spaces of a text without invisible characters', () => {
    const text = 'Total  :  120 €\n\tPrix\u00A0: 12 €';

    expect(stripInvisibleCharacters(text)).toBe(text);
  });
});
