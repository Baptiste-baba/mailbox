import { useCallback, useSyncExternalStore } from 'react';

/** Whether the media query matches now, following it as the window, its screen or input change. */
export function useMediaQuery(query: string): boolean {
  // The same function from one render to the next: a new one would subscribe again each time.
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}
