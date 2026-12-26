import { useEffect, useRef, useState } from 'react';
import { isStatus, type StatusId } from '../../game/statuses';
import { ROLE_IDS, type RoleId } from '../../game/types';

/** Everything in the guide that has a row of its own. */
export type EntryId = RoleId | StatusId;

const KEY = 'belfry.pins';
/** Pins are for one evening. The next time somebody opens the guide, it starts without them. */
const KEEP_MS = 12 * 60 * 60 * 1000;

const isEntry = (id: string): id is EntryId => isStatus(id) || (ROLE_IDS as readonly string[]).includes(id);

function load(): EntryId[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { at: number; ids: string[] } | null;
    if (!saved || !Array.isArray(saved.ids) || !(Date.now() - saved.at < KEEP_MS)) return [];
    return [...new Set(saved.ids)].filter(isEntry);
  } catch {
    return [];
  }
}

/** What a player keeps in view, in the order it was pinned. As much as they like. */
export function usePins(): { pins: EntryId[]; toggle: (id: EntryId) => void; clear: () => void } {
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
