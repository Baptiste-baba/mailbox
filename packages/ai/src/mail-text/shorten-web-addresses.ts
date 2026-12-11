// A web address written out in a mail: between angle brackets, as the text version of an HTML mail
// writes its links, even over several lines; with its scheme, even glued to the word before it; or
// from "www.", which then has to start a word, as "contact@www.example.org" is a mail address.
const WEB_ADDRESS =
  /<(?:https?:\/\/|www\.)[^\s<>"]+(?:[ \t]*\n[ \t]*[^\s<>"]+)*>|https?:\/\/[^\s<>"]+|(?<![\w@./-])www\.[^\s<>"]+/gi;
// "www.info@example.org" is a mail address too: an "@" before any path.
const MAIL_ADDRESS = /^www\.[^/?#]*@/i;
// What ends the sentence around a bare address rather than the address itself. A closing
// parenthesis is told apart below: it may close one the address opened.
const TRAILING_MARKS = new Set(".,;:!?'’]}»*…");

function countOf(text: string, char: string): number {
  return text.split(char).length - 1;
}

// Character by character rather than with a regex: a "[.,…]+$" pattern is quadratic on a long run
// of punctuation inside an address.
function withoutTrailingMarks(address: string): string {
  const opened = countOf(address, '(');
  let closed = countOf(address, ')');
  let end = address.length;
  for (; end > 0; end--) {
    const char = address.charAt(end - 1);
    if (char === ')') {
      if (closed <= opened) break;
      closed--;
    } else if (!TRAILING_MARKS.has(char)) break;
  }
  return address.slice(0, end);
}

// The host is read as a browser reads it: the one it would open, behind a look-alike such as
// "https://banque.example@other.example". An address it cannot read is still hidden.
function marker(address: string): string {
  const url = URL.parse(/^www\./i.test(address) ? `http://${address}` : address);
  return url === null || url.hostname === '' ? '[lien]' : `[lien ${url.hostname}]`;
}

/**
 * The text with each web address replaced by its host alone, as "[lien example.com]". Addresses,
 * tracking ones above all, weigh about a third of what a mail costs to summarize; their host is
 * all a summary needs, to tell a meeting link or a look-alike domain.
 */
export function shortenWebAddresses(text: string): string {
  return text.replace(WEB_ADDRESS, (address) => {
    if (address.startsWith('<')) return marker(address.slice(1, -1).replace(/\s+/g, ''));
    if (MAIL_ADDRESS.test(address)) return address;
    const kept = withoutTrailingMarks(address);
    return `${marker(kept)}${address.slice(kept.length)}`;
  });
}
