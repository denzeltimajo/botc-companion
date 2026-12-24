import type { ShowCard } from '../cards';
import type { RoleId, Team } from '../types';

/**
 * What a tutorial slide shows. Slides are pictures first: a few words on the slide, and whatever there is to explain in
 * `say`, which only the storyteller sees. Everything here is made up, so a tutorial can never give away a real game.
 */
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
  /** The same thing again with other people, for a second example. */
  again?: true;
}

export interface Pick {
  count: 1 | 2;
  /** Cannot be chosen here. */
  blocked: string[];
  /** What the storyteller has to do. */
  hint: string;
  /** The example that teaches the most, for a storyteller who does not want to choose. */
  example: string[];
}

export type Scene =
  | { kind: 'picture'; picture: PictureId }
  /** A character by themselves: the shortest way to say what they do, and when they wake up, if they do. */
  | { kind: 'role'; role: RoleId; short: string; when: string | null }
  /**
   * Shown one after the other. A loop starts again, anything else stays on the last. `dark` keeps the slide black by day
   * too: a wall that goes from black to white and back every few seconds hurts the eyes.
   */
  | { kind: 'table'; views: TableView[]; ms: number; loop: boolean; dark?: true };

/** Small signs next to a player or in the middle of the table. */
export type Sign = 'shield' | 'drop' | 'blade' | 'fish' | 'moon' | 'sun' | 'hand' | 'speech' | 'help';

export type PictureId = 'similar' | 'everyone' | 'kinds' | 'secret' | 'cycle';

/** One moment at a made-up table. */
export interface TableView {
  sky: 'night' | 'day';
  /** Words for this moment, in place of the slide's own second line. */
  line?: { text: string; team?: Team };
  people: Person[];
  links: Link[];
  middle?: Middle;
  /** What the woken player is shown, on the very card a real game would show them. */
  card?: { show: ShowCard; to: string };
}

export interface Person {
  id: string;
  name: string;
  /** The face everybody watching can see. Null is a question mark. */
  face: RoleId | null;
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

/** What the storyteller has done with a deck so far. The same input always gives the same slides, on the phone and on the screen. */
export interface Play {
  picks: string[];
  seed: number;
}
