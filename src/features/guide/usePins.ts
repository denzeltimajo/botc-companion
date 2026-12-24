import { useEffect, useRef, useState } from 'react';
import { ROLE_IDS, type RoleId } from '../../game/types';

const KEY = 'belfry.pins';
/** Pins are for one evening. The next time somebody opens the guide, it starts without them. */
const KEEP_MS = 12 * 60 * 60 * 1000;

function load(): RoleId[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { at: number; ids: RoleId[] } | null;
    if (!saved || !Array.isArray(saved.ids) || !(Date.now() - saved.at < KEEP_MS)) return [];
    return [...new Set(saved.ids)].filter((id) => ROLE_IDS.includes(id));
  } catch {
    return [];
  }
}

/** Characters a player keeps in view, in the order they were pinned. As many as they like. */
export function usePins(): { pins: RoleId[]; toggle: (id: RoleId) => void; clear: () => void } {
  const [pins, setPins] = useState(load);
  const saved = useRef(pins);
  useEffect(() => {
    if (saved.current === pins) return;
    saved.current = pins;
    try {
      localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), ids: pins }));
    } catch {
      // Private browsing: they last until the page is closed.
    }
  }, [pins]);
  return {
    pins,
    toggle: (id) => setPins((now) => (now.includes(id) ? now.filter((p) => p !== id) : [...now, id])),
    clear: () => setPins([]),
  };
}
