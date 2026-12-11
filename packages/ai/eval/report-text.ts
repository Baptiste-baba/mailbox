// What a Markdown viewer turns into a link on its own: an address of the web or a mail address.
const LINKABLE = /(?:https?:\/\/|www\.)\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

// A code span shows its text as written, never as a link; its fence outruns any backticks inside.
function codeSpan(text: string): string {
  const longestRun = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longestRun + 1);
  return `${fence} ${text} ${fence}`;
}

function escapeMarkup(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('[', '\\[')
    .replaceAll(']', '\\]');
}

/**
 * A text of Claude or of a mail as the report shows it, on one line and as written: never as
 * markup, HTML or link. What a viewer would link goes in a code span, the rest is escaped.
 */
export function asReportText(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  let shown = '';
  let from = 0;
  for (const match of line.matchAll(LINKABLE)) {
    shown += escapeMarkup(line.slice(from, match.index)) + codeSpan(match[0]);
    from = match.index + match[0].length;
  }
  return shown + escapeMarkup(line.slice(from));
}
