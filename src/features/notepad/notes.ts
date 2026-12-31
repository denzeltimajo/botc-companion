import { createStore, isObject, read } from '../../app/store';
import { asDrawing, type Drawing } from './drawing';

/** What a player has written and drawn. It stays on their own phone: nothing here is ever sent anywhere. */
export interface Notes {
  text: string;
  drawing: Drawing | null;
  /** The browser would not save the last change. It is gone once the page is closed. */
  unsaved: boolean;
}

const TEXT = 'belfry.notes';
const DRAWING = 'belfry.drawing';
/** What is saved once everything has been rubbed out, because no drawing at all could also mean that the browser lost it. */
const BLANK = { columns: 0, strokes: [] };

const isText = (value: unknown): value is string => typeof value === 'string';

export const notesStore = createStore<Notes>({ text: read(TEXT, isText) ?? '', drawing: asDrawing(read(DRAWING, isObject)), unsaved: false });

function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Saved with every letter and every line, because a phone may close the page at any moment. */
export function setNotes(change: Partial<Pick<Notes, 'text' | 'drawing'>>): void {
  const { unsaved, ...before } = notesStore.get();
  const next = { ...before, ...change };
  const text = !('text' in change || unsaved) || save(TEXT, next.text);
  const drawing = !('drawing' in change || unsaved) || save(DRAWING, next.drawing ?? BLANK);
  notesStore.set({ ...next, unsaved: !text || !drawing });
}

/** The same notes may be open in another tab. True if that one has changed them since. */
export function catchUpNotes(): boolean {
  const now = notesStore.get();
  // What this one has is newer, and there is nothing newer to be read.
  if (now.unsaved) return false;
  const saved = read(DRAWING, isObject);
  const next = { ...now, text: read(TEXT, isText) ?? now.text, drawing: saved ? asDrawing(saved) : now.drawing };
  if (next.text === now.text && JSON.stringify(next.drawing) === JSON.stringify(now.drawing)) return false;
  notesStore.set(next);
  return true;
}
