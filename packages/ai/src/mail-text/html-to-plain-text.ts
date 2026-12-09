import { convert } from 'html-to-text';

// What a model has no use for: addresses and tracking (links, images) and page chrome. Quotations
// are converted too, as "> " lines: the history is removed in one place, at text level, so a forward
// (which mail clients also wrap in a quote) is never lost. The Outlook "#divRplyFwdMsg" header is
// kept for the same reason: only the text-level "De : / Envoyé :" cut can tell reply from forward.
const SKIPPED_SELECTORS = ['img', 'style', 'script', 'head', 'hr'];

export function htmlToPlainText(html: string): string {
  return convert(html, {
    wordwrap: false,
    selectors: [
      { selector: 'a', options: { ignoreHref: true } },
      { selector: 'h1', options: { uppercase: false } },
      { selector: 'h2', options: { uppercase: false } },
      { selector: 'h3', options: { uppercase: false } },
      ...SKIPPED_SELECTORS.map((selector) => ({ selector, format: 'skip' })),
    ],
  });
}
