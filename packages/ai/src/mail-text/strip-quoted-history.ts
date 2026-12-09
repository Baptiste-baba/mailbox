// "Le … a écrit :" and "On … wrote:", which mail clients may wrap over two lines.
const REPLY_HEADER_START = /^(Le|On)\s/;
const REPLY_HEADER_END = /(a écrit|wrote)\s*:\s*$/;
const DIGIT = /\d/;
const ORIGINAL_MESSAGE_LINE = /^-{2,}\s*(Original Message|Message d['’]origine)\s*-{2,}$/i;
const OUTLOOK_FROM_LINE = /^(De|From)\s?:/;
const OUTLOOK_SENT_LINE = /^(Envoyé|Sent)\s?:/;
const OUTLOOK_RECIPIENT_OR_SUBJECT_LINE = /^(À|To|Objet|Subject)\s?:/;
// Outlook lists the headers one after the other, within a few lines.
const OUTLOOK_HEADER_SPAN = 4;
const FORWARD_MARKER =
  /^(-{2,}\s*(Forwarded message|Message transféré)\s*-{2,}|Début du message réexpédié\s*:|Begin forwarded message\s*:)/i;

// The date or time that every mail client writes in the header tells it from a sentence such as
// "Le client nous a écrit :".
function isWrappedReplyHeader(lines: string[], index: number): boolean {
  const line = lines[index] ?? '';
  if (!REPLY_HEADER_START.test(line)) return false;
  const joined = REPLY_HEADER_END.test(line) ? line : `${line} ${lines[index + 1] ?? ''}`;
  return REPLY_HEADER_END.test(joined) && DIGIT.test(joined);
}

function isOutlookHeaderBlock(lines: string[], index: number): boolean {
  if (!OUTLOOK_FROM_LINE.test(lines[index] ?? '')) return false;
  const following = lines.slice(index + 1, index + 1 + OUTLOOK_HEADER_SPAN);
  return (
    following.some((line) => OUTLOOK_SENT_LINE.test(line)) &&
    following.some((line) => OUTLOOK_RECIPIENT_OR_SUBJECT_LINE.test(line))
  );
}

function startsHistory(lines: string[], index: number): boolean {
  return (
    isWrappedReplyHeader(lines, index) ||
    ORIGINAL_MESSAGE_LINE.test(lines[index] ?? '') ||
    isOutlookHeaderBlock(lines, index)
  );
}

function isBlank(lines: string[]): boolean {
  return lines.every((line) => line.trim() === '');
}

const QUOTE_PREFIX = /^(?:>[ \t]?)+/;

function stripQuoting(line: string): string {
  return line.trimStart().replace(QUOTE_PREFIX, '');
}

// Own text only: cut at the first history header, then drop quoted lines. A cut that would leave
// nothing means the mail is a pure quotation, whose content is the point of the mail: it is kept.
function stripReplyHistory(lines: string[]): string[] {
  const cutAt = lines.findIndex((_, index) => startsHistory(lines, index));
  const beforeCut = cutAt === -1 ? lines : lines.slice(0, cutAt);
  const kept = isBlank(beforeCut) ? lines : beforeCut;
  const withoutQuotedLines = kept.filter((line) => !line.trimStart().startsWith('>'));
  return isBlank(withoutQuotedLines) ? kept : withoutQuotedLines;
}

// Everything from a forward marker on is forwarded content, which mail clients often wrap in a
// quote too (Apple Mail): it is kept, only unquoted so that it reads plainly.
export function stripQuotedHistory(text: string): string {
  const lines = text.split('\n');
  const forwardAt = lines.findIndex((line) => FORWARD_MARKER.test(line));
  if (forwardAt === -1) return stripReplyHistory(lines).join('\n');
  const forwarded = lines
    .slice(forwardAt)
    .map((line) => (line.trimStart().startsWith('>') ? stripQuoting(line) : line));
  return [...stripReplyHistory(lines.slice(0, forwardAt)), ...forwarded].join('\n');
}
