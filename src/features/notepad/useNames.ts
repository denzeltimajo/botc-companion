import { useEffect, useState } from 'react';
import { isObject, read, write } from '../../app/store';

const KEY = 'belfry.names';
/** For one evening. The next one may be with other people. */
const KEEP_MS = 12 * 60 * 60 * 1000;

const isList = (value: unknown): value is { at: number; names: string[] } =>
  isObject(value) && typeof value.at === 'number' && Array.isArray(value.names) && value.names.every((name) => typeof name === 'string');

function load(): string[] {
  const saved = read(KEY, isList);
  return saved && Date.now() - saved.at < KEEP_MS ? saved.names : [];
}

/**
 * Who is at the table, for a player who joined with this phone. The storyteller's phone says so whenever something changes. In
 * between, and after a reload without a connection, it is whoever was there the last time.
 */
export function useNames(live: readonly string[] | undefined): readonly string[] {
  const [before] = useState(load);
  const now = live && live.length > 0 ? live : null;
  useEffect(() => {
    if (now) write(KEY, { at: Date.now(), names: now });
  }, [now?.join('\n')]);
  return now ?? before;
}
