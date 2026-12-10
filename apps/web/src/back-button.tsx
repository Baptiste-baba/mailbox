import { IconButton } from '@mailbox/ui';
import { ArrowLeftIcon } from 'lucide-react';
import { fr } from './i18n/fr.ts';
import { shortcuts } from './shortcuts.ts';
import { useShortcut } from './use-shortcut.ts';

/**
 * The way back to the previous screen, at the top left of a screen shown alone on a phone. Escape
 * goes back too, wherever the button is on screen.
 */
export function BackButton({ onBack }: { onBack: () => void }) {
  useShortcut('back', onBack);
  return (
    <IconButton label={fr.common.back} shortcut={shortcuts.back.label} raised onClick={onBack}>
      <ArrowLeftIcon />
    </IconButton>
  );
}
