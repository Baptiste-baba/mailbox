import { htmlToPlainText } from './html-to-plain-text.ts';
import { shortenWebAddresses } from './shorten-web-addresses.ts';
import { stripInvisibleCharacters } from './strip-invisible-characters.ts';
import { stripQuotedHistory } from './strip-quoted-history.ts';
import { stripSignature } from './strip-signature.ts';

/**
 * How much of a body is read at most, text or HTML. The new text of a mail is at its top, and HTML
 * markup is several times heavier than the text it carries: this cap bounds the work on hostile
 * input without losing anything useful. Whoever loads a body need not load more.
 */
export const MAX_RAW_INPUT_LENGTH = 200_000;

// Line by line rather than with a regex: a "[ \t]+$" pattern is quadratic on long runs of spaces.
function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// The text version is what the sender wrote; the HTML one is only converted when it is all there is.
// Invisible characters go and whitespace is normalized first, so every cut works on clean lines,
// whatever the client produced. Web addresses are shortened last, in what is left once the history
// is cut.
export function prepareMailText(body: { text: string | null; html: string | null }): string {
  const raw = body.text ?? body.html;
  if (raw === null) return '';
  const capped = raw.slice(0, MAX_RAW_INPUT_LENGTH);
  const source = stripInvisibleCharacters(body.text === null ? htmlToPlainText(capped) : capped);
  const own = stripSignature(stripQuotedHistory(normalizeWhitespace(source)));
  return shortenWebAddresses(normalizeWhitespace(own));
}
