import { useMediaQuery } from '../use-media-query.ts';

/**
 * How the app arranges itself in the window: one screen at a time (`phone`), the list beside the
 * open mail without the sidebar (`landscape`, a phone turned sideways), or every column (`desktop`).
 * The size of the window decides, never the kind of device.
 */
export type Layout = 'phone' | 'landscape' | 'desktop';

// The `compact:` variant of packages/ui/src/variants.css stands for these two layouts: keep them
// the same sizes.
// Narrower than a tablet held upright.
const PHONE_WINDOW = '(width < 768px)';
// Too short for the sidebar and its columns: wider, the list and the mail stand side by side.
const SHORT_WINDOW = '(height < 500px)';

/** The layout for the current size of the window, following it as the window turns or resizes. */
export function useLayout(): Layout {
  const phone = useMediaQuery(PHONE_WINDOW);
  const short = useMediaQuery(SHORT_WINDOW);
  if (phone) {
    return 'phone';
  }
  return short ? 'landscape' : 'desktop';
}
