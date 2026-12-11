import { ColumnResizeHandle, ResizableColumn, ResizableColumns, useColumnRef } from '@mailbox/ui';
import { usePrefetchQuery } from '@tanstack/react-query';
import { CatchBoundary, Outlet } from '@tanstack/react-router';
import { aiStatusQuery } from '../api/ai-status-query.ts';
import { useServerEvents } from '../api/use-server-events.ts';
import { ComposeDraftProvider, useOpenComposer } from '../features/compose/index.ts';
import { useShortcut } from '../use-shortcut.ts';
import { useLayout } from './layout.ts';
import { MenuProvider } from './menu.tsx';
import { Sidebar } from './sidebar.tsx';
import { SidebarCrash } from './sidebar-message.tsx';
import {
  SIDEBAR_DEFAULT_SIZE,
  useCollapseOnNarrowWindow,
} from './use-collapse-on-narrow-window.ts';
import { useVisibleHeight } from './use-visible-height.ts';

/**
 * Frame of the app around every screen: the sidebar beside the screen on a computer, the screen
 * alone on a phone, upright or turned, with the sidebar in a menu. The new mail being written lives
 * here, so that moving between screens, or turning the phone, keeps it, and so does listening to
 * the server, so that every screen follows what changes. Whether the AI is set up is asked as the
 * app opens, so that the box of a summary never comes after the thread it sums up.
 */
export function Shell() {
  useServerEvents();
  usePrefetchQuery(aiStatusQuery);
  const layout = useLayout();
  const openComposer = useOpenComposer();
  // Here rather than on the "Nouveau mail" button, which is not on screen in every layout.
  useShortcut('newMail', openComposer);
  return (
    <ComposeDraftProvider>
      {layout === 'desktop' ? (
        <DesktopFrame />
      ) : (
        <MenuProvider>
          <CompactFrame />
        </MenuProvider>
      )}
    </ComposeDraftProvider>
  );
}

/**
 * The screen alone, held on what the keyboard leaves on screen while it is open, wherever iOS
 * slides the page. A phone turned sideways keeps the screen clear of its camera, on either side.
 */
function CompactFrame() {
  useVisibleHeight();
  return (
    <div className="fixed inset-x-0 top-0 h-[var(--visible-height,100dvh)] translate-y-(--visible-top) bg-chrome px-screen-0">
      <Outlet />
    </div>
  );
}

/**
 * The sidebar, then the screen. The sidebar takes a share of the window; dragged narrower than its
 * minimum, it folds to its icons.
 */
function DesktopFrame() {
  const sidebar = useColumnRef();
  const onSidebarResize = useCollapseOnNarrowWindow(sidebar);
  return (
    // The columns take the height of their parent: the window, so that only the columns scroll.
    // Installed on an iPad, the frame keeps clear of its status bar and home bar once for all its
    // columns: within it, the edges of the screen are already behind.
    <div className="h-dvh min-h-160 bg-chrome pt-screen-0 pb-screen-0 *:[--screen-bottom:0px] *:[--screen-top:0px]">
      <ResizableColumns id="shell">
        <ResizableColumn
          id="sidebar"
          panelRef={sidebar}
          onResize={onSidebarResize}
          defaultSize={SIDEBAR_DEFAULT_SIZE}
          minSize={240}
          maxSize={320}
          collapsible
          collapsedSize={56}
        >
          <CatchBoundary getResetKey={() => 'sidebar'} errorComponent={SidebarCrash}>
            <Sidebar />
          </CatchBoundary>
        </ResizableColumn>
        <ColumnResizeHandle />
        <ResizableColumn id="screen">
          <Outlet />
        </ResizableColumn>
      </ResizableColumns>
    </div>
  );
}
