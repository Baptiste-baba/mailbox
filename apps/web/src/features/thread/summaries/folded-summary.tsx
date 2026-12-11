import { TextAlignStartIcon } from 'lucide-react';

/**
 * The summary of a folded message on its line, after the icon of summaries, in place of the start
 * of its text. The text of the AI is set as a text node: never markup, never a link.
 */
export function FoldedSummary({ summary }: { summary: string }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.75 text-small text-ink-2">
      <TextAlignStartIcon className="icon-14 text-tint-ink" />
      <span className="truncate">{summary}</span>
    </span>
  );
}
