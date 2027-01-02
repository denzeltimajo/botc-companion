import { current, isDraft } from 'immer';
import type { ShowCard } from '../cards';
import type { Rng } from '../random';
import { isDemon } from '../roles';
import { can, gainOf, isDupe, isThe, seatById, seatName, weaknessOf } from '../seating';
import type { Answer, Game, Registers, RoleId, Seat } from '../types';

/** One thing that happens in a night. Usually somebody is woken for it. */
export interface Step {
  key: string;
  type:
    | 'dusk'
    /** Shows one player who they are, at the very start. */
    | 'character'
    | 'minions'
    /** A Lunatic is told what a Demon is told. */
    | 'fooled'
    | 'demon'
    /** A character's own turn. */
    | 'role'
    /** Somebody is the Demon now. */
    | 'become'
    /** The Goon has changed sides. */
    | 'turned'
    /** The Demon hears whom the Lunatic has chosen. */
    | 'report'
    /** The Demon hears that the Exorcist has found them. */
    | 'stopped'
    /** The Boffin and the Demon learn what else the Demon can do. */
    | 'gift'
    | 'dawn';
  /** The character taking its turn. For a Drunk, the one they believe they are. */
  role: RoleId | null;
  /** Who wakes up, or who it is about if nobody does. */
  seats: string[];
  /** Drunk or poisoned. */
  impaired: boolean;
  /** Nobody is woken. The storyteller decides something, or only has to know about it. */
  quiet?: true;
}

/** What a woken player is asked for. */
export interface Choice {
  /** How many players. None for somebody who only names a character. */
  count: 0 | 1 | 2 | 3;
  lead: string;
  /** Who cannot be chosen. */
  blocked: string[];
  /** They also have to name a character. This is how they are asked. */
  guess?: string;
  /** It has to be a good character, and one that somebody can know they are. */
  good?: true;
  /** They may shake their head instead. */
  optional?: true;
}

/** Why an answer is what it is, for the storyteller. */
export interface Reason {
  /** What the player is shown is right. That includes whatever a Recluse or a Spy passes for. */
  right: boolean;
  text: string;
}

/** What comes of a turn, for the storyteller. */
export interface Outcome {
  /** Who it happens to, to stand out. */
  who?: string;
  text: string;
}

/** Something the storyteller decides in this turn, with everybody it could be. */
export interface Decision {
  label: string;
  /** What to call it if it is nobody. Without this it has to be somebody. */
  nobody?: string;
  options: string[];
}

/** One turn of one player. */
export interface Turn {
  game: Game;
  step: Step;
  self: Seat;
  /** What they are called. */
  who: string;
  answer: Answer;
}

/**
 * Everything that happens in a character's turn at night: whether there is one, what the player is asked and shown, what
 * comes of it, and how to put it to somebody who runs a game for the first time.
 */
export interface Act {
  /** Whether they have a turn tonight. Without it they have one whenever the order of the night says so. */
  due?: (game: Game, seat: Seat) => boolean;
  /** Also if they are dead. */
  dead?: true;
  quiet?: true;
  choice?: (game: Game, step: Step) => Choice | null;
  decision?: (turn: Turn) => Decision | null;
  /** Works out everything that follows from what was chosen, from the truth, and from who passes for something else. */
  fill?: (turn: Turn, enabled: ReadonlySet<RoleId>, rng: Rng) => Answer;
  /** Something that comes out differently if the Recluse or the Spy passes for something else here. */
  reading?: (turn: Turn, registers: Registers) => unknown;
  cards?: (turn: Turn) => ShowCard[];
  /** Makes it happen. `say` writes a line into the history, after the name of the player and the character. */
  commit?: (turn: Turn, say: (line: string) => void) => void;

  // In words. `who` is the player.
  /** How they are woken, in place of “Wake Ana.” */
  wake?: (who: string) => string;
  /** What they do once they are awake, after “Wake Ana.” */
  ask?: string | ((game: Game, step: Step) => string);
  /**
   * The same for whoever has to name a character, and does that on the storyteller's phone. One of twenty or more is easy to
   * tap, and hard to point at across a dark room.
   */
  tap?: string;
  /** What the storyteller does with the answer, in place of “Now show Ana the answer.” */
  tell?: (who: string) => string;
  /** What the choice does, as far as nobody would see it otherwise. */
  effect?: (turn: Turn, weak: string | null) => string | null;
  outcome?: (turn: Turn) => Outcome[];
  /** What it means to leave this turn out. */
  skipped: (who: string) => string;
  recap?: (turn: Turn, chosen: string) => string;
  /** The answer next to the truth. */
  why?: (turn: Turn) => Reason | null;
  /** Why somebody who might be expected to wake up does not. Null if nobody would expect it. */
  asleep?: (game: Game, seat: Seat) => string | null;
  /** The turn is about information, true or false. */
  informs?: true;
  /** The largest number they can be shown, and the smallest, if that is not zero. */
  most?: number | ((game: Game) => number);
  least?: number;
}

export const and = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
export const namesOf = (game: Game, ids: readonly string[]): string => and(ids.map((id) => seatName(game, id)));

/** “Ana is the Drunk”, or whatever else keeps somebody's ability from working. */
export function weakness(game: Game, step: Step): string | null {
  const seat = seatById(game, step.seats[0]);
  if (!seat) return null;
  const name = seatName(game, seat.id);
  if (seat.role && isDupe(seat)) return isThe(game, seat, seat.role);
  // A gift of the Boffin works however drunk or poisoned the Demon is.
  const weak = isGift(step, seat) ? null : weaknessOf(game, seat);
  if (weak) return `${name} is ${weak}`;
  if (isIdle(step, seat)) return `${name} was drunk or poisoned when they chose this ability`;
  return step.impaired ? `${name} is drunk because of the Goon` : null;
}

/** Somebody takes a turn that is not their own: the Demon thanks to the Boffin, or a Philosopher. */
export const isGiven = (step: Step, seat: Seat): boolean => step.type === 'role' && !isDupe(seat) && step.role !== seat.role;
/** It is the Demon, and comes from the Boffin. */
export const isGift = (step: Step, seat: Seat): boolean => isGiven(step, seat) && isDemon(seat.role);
/** A Philosopher chose this while their own ability did not work, so nothing ever comes of it. */
export const isIdle = (step: Step, seat: Seat): boolean => isGiven(step, seat) && gainOf(seat)?.source === step.role && gainOf(seat)?.void === true;

/** What is wrong with this turn in a word, next to the name of whoever takes it. */
export function flawIn(game: Game, step: Step): 'drunk' | 'poisoned' | 'no effect' | null {
  const seat = seatById(game, step.seats[0]);
  if (!seat || step.type !== 'role') return null;
  return (isGift(step, seat) ? null : weaknessOf(game, seat)) ?? (isIdle(step, seat) ? 'no effect' : step.impaired ? 'drunk' : null);
}

export const turnOf = (game: Game, step: Step, answer: Answer): Turn | null => {
  const self = seatById(game, step.seats[0]);
  return self ? { game, step, self, who: seatName(game, self.id), answer } : null;
};

/** Everybody whom the town knows to be dead. Who has died tonight is not to be given away. */
export const knownDead = (game: Game): string[] => game.seats.filter((s) => s.kind === 'player' && s.shownDead).map((s) => s.id);
export const knownAlive = (game: Game): string[] => game.seats.filter((s) => s.kind === 'player' && !s.shownDead).map((s) => s.id);

/** Whom they chose last night, if that rules them out for tonight. */
export const lastNight = (game: Game, step: Step): string[] => {
  const last = game.memory?.[step.key];
  return last && last.cycle === game.cycle - 1 ? last.targets : [];
};

/** A copy to try things out on, also in the middle of a change. */
export const trial = (game: Game): Game => structuredClone(isDraft(game) ? current(game) : game);

/**
 * Where among these players the Goon is, if choosing them makes the chooser drunk: nobody else has chosen the Goon tonight,
 * and the Goon is neither dead, drunk nor poisoned. Otherwise -1.
 */
export function goonAmong(game: Game, key: string, targets: readonly string[]): number {
  const met = game.night.goon;
  if (met && met.after !== key) return -1;
  return targets.findIndex((id) => {
    const seat = seatById(game, id);
    // A Demon who has it from the Boffin does not trip over their own ability.
    return seat !== undefined && seat.alive && !key.endsWith(`:${id}`) && can(game, seat, 'goon');
  });
}
