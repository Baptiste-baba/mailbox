import { useSyncExternalStore } from 'react';

// The `touch:` variant of packages/ui/src/variants.css stands for the same screens: keep them alike.
const TOUCH_SCREEN = '(pointer: coarse)';

function isTouchScreen(): boolean {
  return window.matchMedia(TOUCH_SCREEN).matches;
}

function onTouchScreenChange(onChange: () => void): () => void {
  const query = window.matchMedia(TOUCH_SCREEN);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether a finger drives the screen: keyboard shortcuts are then nothing to mention. */
export function useTouchScreen(): boolean {
  return useSyncExternalStore(onTouchScreenChange, isTouchScreen);
}
