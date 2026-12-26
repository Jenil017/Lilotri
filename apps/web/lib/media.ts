import { useSyncExternalStore } from 'react';

function useMedia(query: string, serverValue = false) {
  return useSyncExternalStore(
    (fn) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', fn);
      return () => mql.removeEventListener('change', fn);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** Sidebar layout from 1024px; below it the map takes the screen and panels become a bottom sheet. */
export const useIsDesktop = () => useMedia('(min-width: 1024px)');
/** Three-column desktop (stats + map + panel) from 1280px. */
export const useIsWide = () => useMedia('(min-width: 1280px)');
export const useReducedMotion = () => useMedia('(prefers-reduced-motion: reduce)');
