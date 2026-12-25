import { ROLES, roleName } from '../roles';
import { ROLE_IDS, type RoleId } from '../types';
import { gameplay, introduction } from './basics';
import { hosting } from './host';
import { roleSlides } from './roles';
import type { Chair, Play, Slide } from './scene';
import { wakeSlides } from './wake';

export type { Chair, Link, Middle, Person, Pick, PictureId, Play, Scene, Sign, Slide, TableView, WakeScene } from './scene';
export { canPlay, wakesUp } from './wake';

/** A tutorial the storyteller can present: the two for everybody, and one for each character. `host` is for the storyteller alone. */
export type DeckId = 'intro' | 'game' | 'host' | RoleId;

/** Which slide the public screen shows. It names a deck and who was tapped on it, and nothing about the real game. */
export interface Lesson {
  deck: DeckId;
  at: number;
  picks: string[];
}

export const isDeck = (id: unknown): id is DeckId => id === 'intro' || id === 'game' || id === 'host' || ROLE_IDS.includes(id as RoleId);

const TITLES: Partial<Record<DeckId, string>> = { intro: 'Introduction', game: 'How to play', host: 'Your first night as storyteller' };
export const deckTitle = (deck: DeckId): string => TITLES[deck] ?? roleName(deck as RoleId);

/** Everybody who can be chosen on an animated slide. Anything else, say from a phone with another version of the app, is nobody. */
const SEATS = ['s0', 's1', 's2', 's3', 's4', 's5', 's6'];

/** The slides that every device draws for itself. They always come first. */
export function pictureSlides(deck: DeckId, picks: readonly string[]): Slide[] {
  if (deck === 'intro') return introduction();
  if (deck === 'game') return gameplay();
  if (deck === 'host') return hosting();
  return roleSlides(
    deck,
    picks.filter((id) => SEATS.includes(id)),
  );
}

/** Everything the storyteller goes through: the pictures, and then a practice night for characters who wake up. */
export const slidesOf = (deck: DeckId, play: Play, chairs: readonly Chair[]): Slide[] => [
  ...pictureSlides(deck, play.picks),
  ...(deck === 'intro' || deck === 'game' || deck === 'host' ? [] : wakeSlides(deck, play, chairs)),
];

/** Everything that is meant for the players' eyes. */
export const DECKS: readonly DeckId[] = ['intro', 'game', ...ROLES.map((r) => r.id)];
