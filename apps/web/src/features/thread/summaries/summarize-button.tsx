import { IconButton } from '@mailbox/ui';
import { useQuery } from '@tanstack/react-query';
import { TextAlignStartIcon } from 'lucide-react';
import { aiStatusQuery } from '../../../api/ai-status-query.ts';
import { fr } from '../../../i18n/fr.ts';
import { shortcuts } from '../../../shortcuts.ts';
import { useShortcut } from '../../../use-shortcut.ts';

/**
 * « Résumer », in the actions of the open thread, and its shortcut: asks for its summaries. Greyed
 * out while the thread loads, and once their boxes are there, waiting, written or failed. Absent
 * when the AI is not set up.
 */
export function SummarizeButton({ ask }: { ask: (() => void) | undefined }) {
  const configured = useQuery(aiStatusQuery).data?.configured === true;
  useShortcut('summarize', () => ask?.());
  if (!configured) {
    return null;
  }
  return (
    <IconButton
      label={fr.summaries.summarize}
      shortcut={shortcuts.summarize.label}
      disabled={ask === undefined}
      onClick={ask}
    >
      <TextAlignStartIcon />
    </IconButton>
  );
}
