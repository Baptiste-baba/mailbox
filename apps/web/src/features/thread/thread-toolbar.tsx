import { Button, IconButton } from '@mailbox/ui';
import {
  ArchiveIcon,
  Clock3Icon,
  EllipsisIcon,
  FolderInputIcon,
  LanguagesIcon,
  ReplyIcon,
} from 'lucide-react';
import { comingSoon } from '../../hint.ts';
import { fr } from '../../i18n/fr.ts';
import { type Layout, useLayout } from '../../shell/layout.ts';
import { shortcuts } from '../../shortcuts.ts';
import { SummarizeButton } from './summaries/summarize-button.tsx';
import { ThreadBackButton } from './thread-back-button.tsx';

interface ThreadToolbarProps {
  /** Asks for the summaries of the thread; absent while it loads, or once their boxes are there. */
  onSummarize?: (() => void) | undefined;
}

/**
 * The actions on the open thread; those that do not exist yet keep their look but do nothing. On a
 * phone, the way back comes first and the actions are icons; replying is the bar at the foot.
 */
export function ThreadToolbar({ onSummarize }: ThreadToolbarProps) {
  const layout = useLayout();
  return (
    <div className="flex flex-none items-center gap-1 border-b border-line px-4 py-3 phone:py-2 phone:pr-2 compact:pt-screen-2">
      {layout === 'phone' ? (
        <PhoneActions onSummarize={onSummarize} />
      ) : (
        <WideActions layout={layout} onSummarize={onSummarize} />
      )}
    </div>
  );
}

function PhoneActions({ onSummarize }: ThreadToolbarProps) {
  return (
    <>
      <ThreadBackButton />
      <div className="ml-auto flex gap-1">
        <ArchiveButton />
        <SnoozeButton />
        <MoveIconButton />
        <SummarizeButton ask={onSummarize} />
        <MoreButton />
      </div>
    </>
  );
}

// Turned sideways, a phone has room for its actions as icons, as upright, beside the reply: neither
// translating nor « Ranger » in words, which would push the reply past the edge of the screen.
function WideActions({
  layout,
  onSummarize,
}: ThreadToolbarProps & { layout: Exclude<Layout, 'phone'> }) {
  const desktop = layout === 'desktop';
  return (
    <>
      <ArchiveButton />
      <SnoozeButton />
      {desktop ? (
        <IconButton
          label={fr.thread.translate}
          {...comingSoon(fr.thread.translate, shortcuts.translate.label)}
        >
          <LanguagesIcon />
        </IconButton>
      ) : (
        <MoveIconButton />
      )}
      <SummarizeButton ask={onSummarize} />
      <MoreButton />
      <div className="ml-auto flex gap-2">
        {desktop && (
          <Button variant="secondary" {...comingSoon(fr.thread.move)}>
            <FolderInputIcon />
            {fr.thread.move}
          </Button>
        )}
        <Button variant="primary" {...comingSoon(fr.thread.reply, shortcuts.reply.label)}>
          <ReplyIcon />
          {fr.thread.reply}
        </Button>
      </div>
    </>
  );
}

function ArchiveButton() {
  return (
    <IconButton
      label={fr.thread.archive}
      {...comingSoon(fr.thread.archive, shortcuts.archive.label)}
    >
      <ArchiveIcon />
    </IconButton>
  );
}

function SnoozeButton() {
  return (
    <IconButton label={fr.thread.snooze} {...comingSoon(fr.thread.snooze, shortcuts.snooze.label)}>
      <Clock3Icon />
    </IconButton>
  );
}

function MoveIconButton() {
  return (
    <IconButton label={fr.thread.move} {...comingSoon(fr.thread.move)}>
      <FolderInputIcon />
    </IconButton>
  );
}

function MoreButton() {
  return (
    <IconButton label={fr.thread.moreActions} {...comingSoon(fr.thread.moreActions)}>
      <EllipsisIcon />
    </IconButton>
  );
}
