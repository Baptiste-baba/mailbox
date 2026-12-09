import type { AppScreen } from './render-app.tsx';

/** The element that scrolls the threads: the parent of their list. */
export function threadListScroller(screen: AppScreen): HTMLElement {
  const scroller = screen.getByRole('list').element().parentElement;
  if (scroller === null) {
    throw new Error('The list of threads has no scroll area.');
  }
  return scroller;
}
