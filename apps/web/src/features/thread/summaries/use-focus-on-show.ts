import { useCallback, useRef } from 'react';

/**
 * Moves the focus to a box as it shows, when asked to just before: the box answers a button that
 * greys out, which would otherwise leave the focus to the page, and focusing brings it into view.
 * Once only: a box shown again later leaves the focus where it is.
 */
export function useFocusOnShow() {
  const pending = useRef(false);
  const onShown = useCallback((box: HTMLElement) => {
    if (pending.current) {
      pending.current = false;
      box.focus();
    }
  }, []);
  const request = () => {
    pending.current = true;
  };
  return { request, onShown };
}
