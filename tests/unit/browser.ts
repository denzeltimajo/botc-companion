import { vi } from 'vitest';

/** What the store needs of a browser. */
export function browser(saved: Record<string, string> = {}) {
  const items = new Map(Object.entries(saved));
  vi.stubGlobal('localStorage', { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) });
  vi.stubGlobal('addEventListener', () => undefined);
  vi.stubGlobal('document', { addEventListener: () => undefined, visibilityState: 'visible' });
  return items;
}

/** The app as it opens, with whatever has been saved. */
export async function open(saved?: Record<string, string>) {
  const items = browser(saved);
  vi.resetModules();
  return { items, ...(await import('../../src/app/store')) };
}

export type App = Awaited<ReturnType<typeof open>>;
