import { ROLES, roleName } from '../roles';
import { ROLE_IDS, type RoleId } from '../types';
import { characterTypes, deduction, gameplay, introduction } from './basics';
import { hosting } from './host';
import { roleSlides } from './roles';
import type { Chair, Play, Slide } from './scene';
import { wakeSlides } from './wake';

export type { Chair, Link, Middle, Person, Pick, PictureId, Play, Scene, Sign, Slide, TableView, WakeScene } from './scene';
export { DOES, ofType, sixes } from './kinds';
export { canPlay, wakesUp } from './wake';

/** The tutorials for everybody, in the order that makes sense for a table that has never played anything like it. */
export const BASICS = ['genre', 'intro', 'types', 'game'] as const;
type Basic = (typeof BASICS)[number];

/** A tutorial the storyteller can present: the ones for everybody, and one for each character. `host` is for the storyteller alone. */
export type DeckId = Basic | 'host' | RoleId;

/**
 * Raised whenever slides change, and a test insists on it. The phone only says which slide is up, and the screen draws it by
 * itself, so a screen that was opened with other slides would show something else than the storyteller is talking about.
 */
export const SLIDES_VERSION = 2;

/** Which slide the public screen shows. It names a deck and who was tapped on it, and nothing about the real game. */
export interface Lesson {
  deck: DeckId;
  at: number;
  picks: string[];
  /** The characters of the preset, for slides that show some of them. Anybody can read the same list in the guide. */
  roles?: RoleId[];
}

const isBasic = (id: unknown): id is Basic => BASICS.includes(id as Basic);
export const isDeck = (id: unknown): id is DeckId => isBasic(id) || id === 'host' || ROLE_IDS.includes(id as RoleId);

const TITLES: Partial<Record<DeckId, string>> = {
  genre: 'Never played Mafia?',
  intro: 'Introduction',
  types: 'Character types',
  game: 'How to play',
  host: 'Your first night as storyteller',
};
export const deckTitle = (deck: DeckId): string => TITLES[deck] ?? roleName(deck as RoleId);

/** Everybody who can be chosen on a slide. Anything else, say from a phone with another version of the app, is nobody. */
const SEATS = ['s0', 's1', 's2', 's3', 's4', 's5', 's6'];

/** The slides that every device draws for itself. They always come first. */
export function pictureSlides(deck: DeckId, picks: readonly string[]): Slide[] {
  if (deck === 'genre') return deduction();
  if (deck === 'intro') return introduction();
  if (deck === 'types') return characterTypes();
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
  ...(isBasic(deck) || deck === 'host' ? [] : wakeSlides(deck, play, chairs)),
];

/** Everything that is meant for the players' eyes. */
export const DECKS: readonly DeckId[] = [...BASICS, ...ROLES.map((r) => r.id)];
