import { chance, pick, sample, shuffle, type Rng } from './random';
import { ROLES, isDemon, isMinion, teamCount, teamOf } from './roles';
import { aliveDemon, isAlive, isEvil, isImpaired, players, seatName, sideOf, stepsBetween } from './seating';
import type { Game, RoleId, Seat, Team } from './types';

/**
 * Things to tell a Savant, for a storyteller who does not want to make them up with somebody waiting. Each is about the game as
 * it is now, and either true or false. They help about as much as what a Townsfolk learns in a night, and never say outright who
 * the Demon is.
 */
export interface Tale {
  text: string;
  right: boolean;
  /** What kind of thing it is. Two of a kind would say too much, as soon as they contradict each other. */
  about: string;
}

const NUMBER = ['None', 'Exactly one', 'Exactly two', 'All three'];

/** Comes up with something that is right, or with something that is not. Null if this table has nothing like that to offer. */
type Teller = (game: Game, self: Seat, right: boolean, listed: ReadonlySet<RoleId>, rng: Rng) => string | null;

const others = (game: Game, self: Seat): Seat[] => players(game).filter((s) => s.id !== self.id && s.role !== null);
/** In seat order, because any other would seem to mean something. */
const some = (game: Game, self: Seat, count: number, rng: Rng, among: (seat: Seat) => boolean = () => true): Seat[] => {
  const found = sample(others(game, self).filter(among), count, rng).map((s) => s.id);
  return found.length === count ? players(game).filter((s) => found.includes(s.id)) : [];
};
const names = (game: Game, seats: readonly Seat[], word = 'and'): string => {
  const all = seats.map((s) => seatName(game, s.id));
  return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} ${word} ${all.at(-1)}`;
};

/** One of two sentences that say the opposite of each other. */
const either = (fact: boolean, right: boolean, yes: string, no: string): string => (fact === right ? yes : no);

const evilAmong: Teller = (game, self, right, _, rng) => {
  const three = some(game, self, 3, rng);
  if (three.length === 0) return null;
  const truth = three.filter(isEvil).length;
  const said = right ? truth : pick([0, 1, 2].filter((n) => n !== truth), rng)!;
  return `${NUMBER[said]} of ${names(game, three)} ${said === 1 ? 'is' : 'are'} evil.`;
};

const sameSide: Teller = (game, self, right, _, rng) => {
  const two = some(game, self, 2, rng);
  if (two.length === 0) return null;
  return `${names(game, two)} are on ${either(sideOf(two[0]!) === sideOf(two[1]!), right, 'the same side', 'different sides')}.`;
};

/** Somebody nobody would ask about is no help: what the Savant is themselves, and the Demon, who is often known. */
const inPlay: Teller = (game, self, right, listed, rng) => {
  const role = pick(ROLES.filter((r) => listed.has(r.id) && !isDemon(r.id) && r.id !== self.role && r.id !== 'savant'), rng);
  return role ? `There is ${either(players(game).some((s) => s.role === role.id), right, 'a', 'no')} ${role.name} in this game.`.replace(/\ba (?=[AEIO])/, 'an ') : null;
};

const outsiders: Teller = (game, _self, right, _, rng) => {
  const truth = players(game).filter((s) => s.role && teamOf(s.role) === 'outsider').length;
  const said = right ? truth : Math.max(0, truth + (truth === 0 || chance(0.5, rng) ? 1 : -1));
  return `There ${said === 1 ? 'is' : 'are'} ${teamCount('outsider', said)} in this game.`;
};

const demonNextToMinion: Teller = (game, _self, right) => {
  const demon = aliveDemon(game);
  const minions = players(game).filter((s) => isMinion(s.role));
  if (!demon || minions.length === 0) return null;
  return `The Demon ${either(minions.some((s) => stepsBetween(game, demon.id, s.id) === 1), right, 'sits', 'does not sit')} next to a Minion.`;
};

const closer: Teller = (game, self, right, _, rng) => {
  const demon = aliveDemon(game);
  const two = some(game, self, 2, rng, (s) => s.id !== demon?.id);
  if (!demon || two.length === 0) return null;
  const [a, b] = shuffle(two, rng).map((s) => ({ name: seatName(game, s.id), far: stepsBetween(game, demon.id, s.id) })) as [{ name: string; far: number }, { name: string; far: number }];
  if (a.far === b.far) return null;
  const [near, far] = a.far < b.far === right ? [a, b] : [b, a];
  return `The Demon sits closer to ${near.name} than to ${far.name}.`;
};

const evilDead: Teller = (game, _self, right) => {
  const dead = players(game).filter((s) => s.shownDead && !isAlive(s));
  if (dead.length === 0) return null;
  return dead.length === 1
    ? `${seatName(game, dead[0]!.id)}, who is dead, was ${either(isEvil(dead[0]!), right, 'evil', 'good')}.`
    : either(dead.some(isEvil), right, 'At least one of the dead players is evil.', 'None of the dead players is evil.');
};

const weak: Teller = (game, self, right) =>
  either(
    players(game).some((s) => s.id !== self.id && isImpaired(game, s)),
    right,
    'Somebody else’s ability does not work right now, because they are drunk or poisoned.',
    'Nobody else is drunk or poisoned right now.',
  );

const teamAmong: Teller = (game, self, right, _, rng) => {
  const team = pick<Team>(['outsider', 'minion'], rng)!;
  const isThat = (s: Seat) => teamOf(s.role!) === team;
  const match = some(game, self, 1, rng, isThat);
  const rest = some(game, self, right ? 2 : 3, rng, (s) => !isThat(s));
  if (rest.length === 0 || (right && match.length === 0)) return null;
  const three = players(game).filter((s) => rest.includes(s) || (right && match.includes(s)));
  return `One of ${names(game, three)} is ${team === 'outsider' ? 'an Outsider' : 'a Minion'}.`;
};

const evilNeighbors: Teller = (game, _self, right) => {
  const ring = players(game);
  const fact = ring.some((s, i) => isEvil(s) && isEvil(ring[(i + 1) % ring.length]!));
  return either(fact, right, 'Somewhere at this table, two evil players sit next to each other.', 'No two evil players sit next to each other.');
};

const TELLERS: Record<string, Teller> = { evilAmong, sameSide, inPlay, outsiders, demonNextToMinion, closer, evilDead, weak, teamAmong, evilNeighbors };

/** Something true, or something false, of another kind than `not`. */
export function taleFor(game: Game, self: Seat, right: boolean, listed: ReadonlySet<RoleId>, rng: Rng, not: readonly string[] = []): Tale {
  const kinds = Object.keys(TELLERS).filter((about) => !not.includes(about));
  // Some depend on who is picked, and do not work out every time.
  for (const about of [...shuffle(kinds, rng), ...shuffle(kinds, rng), ...shuffle(kinds, rng)]) {
    const text = TELLERS[about]!(game, self, right, listed, rng);
    if (text) return { text, right, about };
  }
  return { text: outsiders(game, self, right, listed, rng)!, right, about: 'outsiders' };
}

/** Two things to tell them. Normally one is true and one is not, in any order. Both are false if their ability does not work. */
export function talesFor(game: Game, self: Seat, works: boolean, listed: ReadonlySet<RoleId>, rng: Rng): [Tale, Tale] {
  const first = taleFor(game, self, works && chance(0.5, rng), listed, rng);
  return [first, taleFor(game, self, works && !first.right, listed, rng, [first.about])];
}
