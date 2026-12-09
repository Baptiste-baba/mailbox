import { useMediaQuery } from '../use-media-query.ts';

// The `touch:` variant of packages/ui/src/variants.css stands for the same screens: keep them alike.
const TOUCH_SCREEN = '(pointer: coarse)';

/** Whether a finger drives the screen, as on a phone or a tablet. */
export function useTouchScreen(): boolean {
  return useMediaQuery(TOUCH_SCREEN);
}
