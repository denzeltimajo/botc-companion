import type { ShowCard } from '../cards';
import type { Game, RoleId, Team } from '../types';

/**
 * What a tutorial slide shows: one picture and a few words, and whatever there is to explain in `say`, which only the
 * storyteller sees. Neither the picture nor the words change while it is up. Somebody is talking about them, and nobody can
 * explain a slide that has moved on. Everything here is made up, so a tutorial can never give away a real game.
 */
/** What a slide about numbers has to know: how many people are at the table, and which characters are in their guide. */
export interface Party {
  players: number;
  listed: readonly RoleId[];
}

export interface Slide {
  /** Consecutive slides at the same table keep the table, so people move, fall asleep and die instead of being swapped. */
  id: string;
  title: string;
  /** A few more words, if the picture needs them. */
  line?: string;
  /** The side those words are about, for their color. */
  team?: Team;
  /** For the storyteller's eyes only. */
  say: string;
  scene: Scene;
  /** The storyteller taps who is chosen, and everything after that follows from it. */
  pick?: Pick;
  /** What the main button on the remote says, if there is something better than “Next”. */
  next?: string;
}

export interface Pick {
  count: 1 | 2 | 3;
  /** Cannot be chosen here. */
  blocked: string[];
  /** What the storyteller has to do. */
  hint: string;
  /** A character has to be named, and not a player. These are the ones to choose from. */
  roles?: RoleId[];
  /** They may shake their head instead. */
  optional?: true;
}

export type Scene =
  /** `sky` is for something that happens by night or by day. */
  | { kind: 'picture'; picture: PictureId; sky?: TableView['sky'] }
  /** A character by themselves: the shortest way to say what they do, and when they wake up, if they do. */
  | { kind: 'role'; role: RoleId; short: string; when: string | null }
  /** One moment at a made-up table. */
  | { kind: 'table'; view: TableView }
  | WakeScene;

/**
 * A practice night. The public screen draws it with the very screens of a real one, from a game made up for it. Everybody is
 * asleep while there is no card.
 */
export interface WakeScene {
  kind: 'wake';
  role: RoleId;
  game: Game;
  /** Who plays the character. */
  actor: string;
  card: ShowCard | null;
  /** What the storyteller may change about the answer, as in a real night. */
  tune?: { kind: 'yes'; yes: boolean } | { kind: 'number'; n: number; min: number; max: number } | { kind: 'other' };
}

/** Small signs next to a player or in the middle of the table. */
export type Sign = 'shield' | 'drop' | 'blade' | 'sun' | 'moon' | 'help';

export type PictureId =
  // Other games
  | 'games'
  | 'ending'
  // Introduction and character types
  | 'similar'
  | 'everyone'
  | 'good'
  | 'evil'
  | 'kinds'
  | 'numbers'
  | Team
  // How to play
  | 'join'
  | 'sleep'
  | 'learn'
  | 'point'
  | 'truth'
  | 'morning'
  // For the storyteller
  | 'views'
  | 'wake'
  | 'button'
  | 'day'
  | 'box'
  | 'undo';

/** One moment at a made-up table. */
export interface TableView {
  sky: 'night' | 'day';
  people: Person[];
  links: Link[];
  middle?: Middle;
}

export interface Person {
  id: string;
  name: string;
  /** The face everybody watching can see. Null is a question mark. */
  face: RoleId | null;
  /** In a game without characters: just somebody, or one of the wolves. */
  figure?: 'person' | 'wolf';
  /** A second, smaller face: whom they look like, think they are, or can act as. */
  also?: RoleId;
  /** Colors a question mark, when the team is known and the character is not. */
  team?: Team;
  eyes?: 'open' | 'closed';
  dead?: true;
  /** This is about them. */
  lit?: true;
  /** Their ability does not work. */
  weak?: true;
  badge?: Sign;
  hand?: 'up' | 'down';
  talks?: true;
}

export interface Link {
  from: string;
  to: string;
  /** Pointing at someone, two people who know each other, or an attack. */
  kind: 'point' | 'bond' | 'kill';
  /** The attack is stopped. */
  stopped?: true;
}

export interface Middle {
  icon?: Sign;
  number?: number;
  word?: string;
  team?: Team;
}

/** What the storyteller has done with a deck so far. The same input always gives the same slides. */
export interface Play {
  picks: string[];
  /** Decides who is what at the practice table. */
  seed: number;
  /** Who plays the character in a practice night. The first player until somebody else is chosen. */
  actor: string | null;
  /** How often the storyteller asked for another answer. */
  round: number;
  /** An answer the storyteller has chosen to show instead. */
  yes: boolean | null;
  number: number | null;
  /** The character somebody has named. */
  guess: RoleId | null;
  /** They have shaken their head. */
  pass: boolean;
  /** Whoever names a character points at the public screen. Otherwise they are handed the storyteller's phone, as usual. */
  pointing?: boolean;
  /** The characters in the players' guide. */
  listed?: readonly RoleId[];
}

/** Somebody at the table: where they sit and what they are called. A practice night never gets to know more than that. */
export interface Chair {
  id: string;
  name: string;
  empty: boolean;
}
