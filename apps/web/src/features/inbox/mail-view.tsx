import { ColumnResizeHandle, ResizableColumn, ResizableColumns } from '@mailbox/ui';
import { CatchBoundary, Outlet, useMatch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { fr } from '../../i18n/fr.ts';
import { useLayout } from '../../shell/layout.ts';
import { NewMailFloatingButton } from '../../shell/new-mail-button.tsx';
import { MailList } from './mail-list.tsx';
import { ThreadListCrash } from './thread-list-states.tsx';

/**
 * A mail view: the list of its threads and the open thread, or the new mail. Side by side and
 * resizable on a computer, side by side on a phone turned sideways, one at a time on a phone. On a
 * phone "Nouveau" floats over the list, the sidebar being in a menu.
 */
export function MailView() {
  const layout = useLayout();
  const list = (
    <section aria-label={fr.inbox.listLabel} className="flex h-full flex-col">
      <CatchBoundary getResetKey={() => 'mail-list'} errorComponent={ThreadListCrash}>
        <MailList />
      </CatchBoundary>
    </section>
  );
  const pane = (
    <main className="flex h-full min-w-0 flex-col bg-page">
      <Outlet />
    </main>
  );
  if (layout !== 'desktop') {
    return <CompactMailView upright={layout === 'phone'} list={list} pane={pane} />;
  }
  return (
    <ResizableColumns id="mail-view">
      <ResizableColumn id="list" defaultSize="36%" minSize={300} maxSize="50%">
        {list}
      </ResizableColumn>
      <ColumnResizeHandle />
      <ResizableColumn id="thread" minSize={360}>
        {pane}
      </ResizableColumn>
    </ResizableColumns>
  );
}

interface CompactMailViewProps {
  /** On a phone held upright, rather than turned sideways. */
  upright: boolean;
  list: ReactNode;
  pane: ReactNode;
}

/**
 * Upright, the list with "Nouveau" floating over it, or what was opened from it over the whole
 * screen; sideways, the two side by side. The same elements either way, so that turning the phone
 * keeps the list where it was scrolled and the open mail as it was. Upright, the list stays laid
 * out under what was opened, only invisible, so that coming back finds it scrolled where it was.
 */
function CompactMailView({ upright, list, pane }: CompactMailViewProps) {
  const onList = useMatch({ from: '/_shell/$view/', shouldThrow: false }) !== undefined;
  const listShown = onList || !upright;
  const paneShown = !onList || !upright;
  return (
    <div className="relative flex h-full">
      <div
        className={`relative flex-none ${upright ? 'w-full' : 'w-92 border-r border-line'} ${listShown ? '' : 'invisible'}`}
      >
        {list}
        {listShown && <NewMailFloatingButton />}
      </div>
      {paneShown && <div className={upright ? 'absolute inset-0' : 'min-w-0 flex-1'}>{pane}</div>}
    </div>
  );
}
