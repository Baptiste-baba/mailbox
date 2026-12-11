import { TextAlignStartIcon } from 'lucide-react';

/**
 * The summary of a folded message after the icon of summaries, in place of the start of its text:
 * on one line, or under the name on a phone. The text of the AI is set as a text node: never
 * markup, never a link.
 */
export function FoldedSummary({ summary }: { summary: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1.75 text-small text-ink-2 phone:items-start">
      {/* The offset centres the icon on the first line of text-small, the line it sits beside. */}
      <TextAlignStartIcon className="icon-14 flex-none text-tint-ink phone:mt-0.75" />
      <span className="min-w-0 truncate phone:line-clamp-2 phone:whitespace-normal">{summary}</span>
    </span>
  );
}
