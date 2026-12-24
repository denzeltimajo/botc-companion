import { ROLES, roleName } from '../roles';
import { ROLE_IDS, type RoleId } from '../types';
import { gameplay, introduction } from './basics';
import { NIGHT_ROLES, roleSlides } from './roles';
import type { Play, Slide } from './scene';

export type { Link, Middle, Person, Pick, PictureId, Play, Scene, Sign, Slide, TableView } from './scene';

/** A tutorial the storyteller can present: the two for everybody, and one for each character. */
export type DeckId = 'intro' | 'game' | RoleId;

/** Where a presentation stands. It names a deck and what has been tapped, and nothing about the real game. */
export interface Lesson extends Play {
  deck: DeckId;
  at: number;
}

export const isDeck = (id: unknown): id is DeckId => id === 'intro' || id === 'game' || ROLE_IDS.includes(id as RoleId);

export const deckTitle = (deck: DeckId): string => (deck === 'intro' ? 'Introduction' : deck === 'game' ? 'How to play' : roleName(deck));

/** Characters with a night to play through. */
export const hasNight = (role: RoleId): boolean => NIGHT_ROLES.includes(role);

/** Everybody who can be chosen in a tutorial. Anything else, say from a phone with another version of the app, is nobody. */
const SEATS = ['s0', 's1', 's2', 's3', 's4', 's5', 's6'];

export function slidesOf(deck: DeckId, { picks, seed }: Play): Slide[] {
  if (deck === 'intro') return introduction();
  if (deck === 'game') return gameplay();
  return roleSlides(deck, { picks: picks.filter((id) => SEATS.includes(id)), seed: Math.max(1, Math.floor(seed) || 1) });
}

export const DECKS: readonly DeckId[] = ['intro', 'game', ...ROLES.map((r) => r.id)];
