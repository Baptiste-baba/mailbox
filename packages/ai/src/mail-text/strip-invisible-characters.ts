// A run of characters that show nothing, the spaces around them included. Invisible characters are
// those Unicode says to ignore when they cannot be shown: zero-width spaces and joiners, soft
// hyphens, the grapheme joiner, byte order marks, direction controls, variation selectors, and the
// tag characters that can carry a text no reader sees. One character class, so a long run is read
// once, without backtracking.
const BLANK_RUN = /[\p{Default_Ignorable_Code_Point}\p{Space_Separator}\t]+/gu;
const INVISIBLE = /\p{Default_Ignorable_Code_Point}/u;
const SPACE = /[\p{Space_Separator}\t]/u;
const JOINERS = /[\u200C\u200D]/gu;
// A character that shows: a letter, a mark, a digit or a symbol, emoji included. Two code units
// are read on each side, the length of an emoji. The v flag, not u: with u, the V8 of Node 26
// finds no emoji in "👩" for a class followed by "$".
const SHOWN_LAST = /[\p{L}\p{M}\p{N}\p{S}]$/v;
const SHOWN_FIRST = /^[\p{L}\p{M}\p{N}\p{S}]/v;

// A joiner alone between two characters that show carries meaning: it makes one emoji of two
// (👩‍💻), or shapes a word of a script that uses it, such as Persian.
function keptJoiner(text: string, run: string, start: number): string {
  const [joiner, ...others] = run.match(JOINERS) ?? [];
  if (joiner === undefined || others.length > 0) return '';
  const end = start + run.length;
  const joined =
    SHOWN_LAST.test(text.slice(Math.max(0, start - 2), start)) &&
    SHOWN_FIRST.test(text.slice(end, end + 2));
  return joined ? joiner : '';
}

/**
 * The text without the characters a reader never sees. Mailing tools pad the preview of a mail
 * with them, between spaces, to the point of weighing more than its text: such a run becomes one
 * space. Glued to a word, they go, so that it reads whole. Spaces without them are left alone.
 */
export function stripInvisibleCharacters(text: string): string {
  return text.replace(BLANK_RUN, (run: string, start: number) => {
    if (!INVISIBLE.test(run)) return run;
    if (SPACE.test(run)) return ' ';
    return keptJoiner(text, run, start);
  });
}
