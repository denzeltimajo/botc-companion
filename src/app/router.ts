import { useSyncExternalStore } from 'react';

/** Hash routes, because GitHub Pages serves a single file and has no server-side routing. */
export type Route = { page: 'home' } | { page: 'storyteller' } | { page: 'screen' } | { page: 'guide'; code: string } | { page: 'join'; code: string };

function parse(hash: string): Route {
  const [page, code] = hash.replace(/^#\/?/, '').split('/');
  if (page === 'storyteller') return { page };
  if (page === 'screen') return { page };
  if (page === 'guide' || page === 'join') return { page, code: code ?? '' };
  return { page: 'home' };
}

const subscribe = (listener: () => void) => {
  addEventListener('hashchange', listener);
  return () => removeEventListener('hashchange', listener);
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  return parse(hash);
}

export const go = (page: 'home' | 'storyteller' | 'screen'): void => {
  location.hash = page === 'home' ? '/' : `/${page}`;
};
