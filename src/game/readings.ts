import { chance, pick, sample, type Rng } from './random';
import { ROLES, isDemon, isEvilTeam, isMinion, teamOf } from './roles';
import { disguiseOf, isAlive, isEvil, livingNeighbors, players, seatById, stepsBetween } from './seating';
import { canClaim, rolesInPlay } from './setup';
import type { Game, PairRole, Registers, RoleId, Seat, Team } from './types';

/** What the information characters learn, true or false. */

export const rollRegisters = (rng: Rng): Registers => ({ recluse: chance(0.5, rng), spy: chance(0.5, rng) });

/** The Recluse and the Spy only misregister while their own ability works. So does a Philosopher who has chosen the Recluse. */
export const mayMisregister = (game: Game, seat: Seat, role: 'recluse' | 'spy'): boolean => disguiseOf(game, seat) === role;

export function readsEvil(game: Game, seat: Seat, registers: Registers): boolean {
  if (mayMisregister(game, seat, 'recluse')) return registers.recluse || isEvil(seat);
  if (mayMisregister(game, seat, 'spy')) return !registers.spy;
  return isEvil(seat);
}

/** Everybody evil who sits next to somebody evil, two by two. */
export function chefPairs(game: Game, registers: Registers): Array<[Seat, Seat]> {
  const ring = players(game);
  return ring
    .map((seat, i): [Seat, Seat] => [seat, ring[(i + 1) % ring.length]!])
    .filter((pair) => pair.every((seat) => readsEvil(game, seat, registers)));
}

export const chefCount = (game: Game, registers: Registers): number => chefPairs(game, registers).length;

export const empathCount = (game: Game, self: string, registers: Registers): number =>
  livingNeighbors(game, self).filter((seat) => readsEvil(game, seat, registers)).length;

export const demonAmong = (game: Game, targets: readonly string[], registers: Registers): boolean =>
  targets.some((id) => {
    const seat = seatById(game, id);
    if (!seat) return false;
    if (isDemon(seat.role) || seat.tokens.some((t) => t.kind === 'herring')) return true;
    return mayMisregister(game, seat, 'recluse') && registers.recluse;
  });

const enabledIn = (enabled: ReadonlySet<RoleId>, test: (team: Team) => boolean): RoleId[] =>
  ROLES.filter((r) => enabled.has(r.id) && test(r.team)).map((r) => r.id);

/** Prefer a character nobody holds, so a misregistering player does not clash with a real one. */
function impostorRole(game: Game, options: RoleId[], rng: Rng): RoleId | null {
  const inPlay = new Set(rolesInPlay(game));
  const free = options.filter((id) => !inPlay.has(id));
  return pick(free.length > 0 ? free : options, rng) ?? null;
}

/** The character shown to an Undertaker or a Ravenkeeper. */
export function shownRole(
  game: Game,
  target: string,
  registers: Registers,
  enabled: ReadonlySet<RoleId>,
  rng: Rng,
): RoleId | null {
  const seat = seatById(game, target);
  if (!seat?.role) return null;
  if (mayMisregister(game, seat, 'recluse') && registers.recluse) return impostorRole(game, enabledIn(enabled, isEvilTeam), rng) ?? seat.role;
  if (mayMisregister(game, seat, 'spy') && registers.spy)
    return impostorRole(game, enabledIn(enabled, (t) => !isEvilTeam(t)).filter((id) => id !== 'drunk'), rng) ?? seat.role;
  return seat.role;
}

/** From the list, or from everybody if there is none like that on it. */
const some = (enabled: ReadonlySet<RoleId>, test: (id: RoleId) => boolean): RoleId[] => {
  const listed = ROLES.map((r) => r.id).filter(test);
  const found = listed.filter((id) => enabled.has(id));
  return found.length > 0 ? found : listed;
};

/**
 * The good and the evil character a Dreamer is shown about somebody. One of the two is who they are, or neither if the ability
 * does not work. What goes with it is meant to be believed: mostly an evil character that really is in the game, or for
 * somebody evil a good one that nobody has, and that the Demon was told about.
 */
export function dreamOf(game: Game, target: string, registers: Registers, truthful: boolean, enabled: ReadonlySet<RoleId>, rng: Rng): [good: RoleId, evil: RoleId] | null {
  const seat = seatById(game, target);
  if (!seat?.role) return null;
  const seen = truthful ? shownRole(game, target, registers, enabled, rng) : null;
  const inPlay = new Set(rolesInPlay(game));
  const likely = (options: RoleId[], wanted: (id: RoleId) => boolean): RoleId => {
    const better = options.filter(wanted);
    return pick(better.length > 0 && chance(0.75, rng) ? better : options, rng)!;
  };
  const isBad = (id: RoleId) => isEvilTeam(teamOf(id));
  const good = some(enabled, (id) => canClaim(id) && id !== seat.role);
  const free = good.filter((id) => !inPlay.has(id));
  return [
    seen && !isBad(seen) ? seen : likely(free.length > 0 ? free : good, (id) => game.bluffs.includes(id)),
    seen && isBad(seen) ? seen : likely(some(enabled, (id) => isBad(id) && id !== seat.role), (id) => inPlay.has(id)),
  ];
}

/** Everybody dead who is evil, for the Oracle. Who has died tonight is among them. */
export const evilDead = (game: Game, registers: Registers): Seat[] => deadPlayers(game).filter((seat) => readsEvil(game, seat, registers));
export const deadPlayers = (game: Game): Seat[] => players(game).filter((s) => !isAlive(s));

export type PairTeam = 'townsfolk' | 'outsider' | 'minion';

/** Who is shown two players, and what kind of character one of the two has. */
export const PAIRS: Record<PairRole, PairTeam> = { washerwoman: 'townsfolk', librarian: 'outsider', investigator: 'minion' };

export interface PairReading {
  role: RoleId | null;
  /** The real match first, then the decoy. Never show them in this order. */
  targets: string[];
  none: boolean;
}

/** Washerwoman, Librarian and Investigator when their ability works. */
export function truePair(
  game: Game,
  self: string,
  team: PairTeam,
  registers: Registers,
  enabled: ReadonlySet<RoleId>,
  rng: Rng,
): PairReading {
  const others = players(game).filter((s) => s.id !== self && s.role !== null);
  const matches = others.filter((seat) => {
    if (teamOf(seat.role!) === team) return true;
    if (team === 'minion') return mayMisregister(game, seat, 'recluse') && registers.recluse;
    return mayMisregister(game, seat, 'spy') && registers.spy;
  });
  const match = pick(matches, rng);
  if (!match) return { role: null, targets: [], none: team === 'outsider' };
  const role =
    teamOf(match.role!) === team
      ? match.role!
      : impostorRole(
          game,
          enabledIn(enabled, (t) => t === team).filter((id) => id !== 'drunk'),
          rng,
        );
  const decoy = pick(
    others.filter((s) => s.id !== match.id),
    rng,
  );
  return { role, targets: decoy ? [match.id, decoy.id] : [match.id], none: false };
}

/** The same three characters while drunk or poisoned: neither player shown is that character. */
export function falsePair(
  game: Game,
  self: string,
  team: PairTeam,
  acting: RoleId,
  enabled: ReadonlySet<RoleId>,
  rng: Rng,
): PairReading {
  const others = players(game).filter((s) => s.id !== self);
  const someoneMatches = players(game).some((s) => s.role !== null && teamOf(s.role) === team);
  if (team === 'outsider' && someoneMatches && chance(0.25, rng)) return { role: null, targets: [], none: true };
  const role = pick(
    enabledIn(enabled, (t) => t === team).filter((id) => id !== acting && others.filter((s) => s.role !== id).length >= 2),
    rng,
  );
  if (!role) return { role: null, targets: [], none: team === 'outsider' };
  const targets = sample(
    others.filter((s) => s.role !== role),
    2,
    rng,
  ).map((s) => s.id);
  return { role, targets, none: false };
}

/** A believable wrong number. */
export function falseNumber(truth: number, max: number, rng: Rng, least = 0): number {
  const options = Array.from({ length: Math.max(1, max - least) + 1 }, (_, n) => n + least).filter((n) => n !== truth);
  return pick(options, rng) ?? truth;
}

/** With n evil players in the circle there can be at most n - 1 neighboring pairs. */
export const chefCeiling = (game: Game): number => Math.max(1, players(game).filter(isEvil).length - 1);

/**
 * The Demon and the Minion closest to it, for the Clockmaker. A Recluse may pass for a Minion and a Spy for none, unless there is
 * nobody else to count to.
 */
export function nearestMinion(game: Game, registers: Registers): { demon: Seat; minion: Seat; steps: number } | null {
  const everyone = players(game);
  const demons = everyone.filter((s) => isDemon(s.role));
  const living = demons.filter((s) => s.alive);
  const minions = everyone.filter((s) => isMinion(s.role));
  const known = minions.filter((s) => !(mayMisregister(game, s, 'spy') && registers.spy));
  const recluse = everyone.filter((s) => mayMisregister(game, s, 'recluse') && registers.recluse);
  const found = [...(known.length + recluse.length > 0 ? known : minions), ...recluse];
  const pairs = (living.length > 0 ? living : demons).flatMap((demon) => found.map((minion) => ({ demon, minion, steps: stepsBetween(game, demon.id, minion.id) })));
  return pairs.reduce<(typeof pairs)[number] | null>((best, now) => (best && best.steps <= now.steps ? best : now), null);
}

/** Nobody sits further apart than on opposite sides of the circle. */
export const farthest = (game: Game): number => Math.floor(players(game).length / 2);

/** Whoever could be the Demon as far as the table knows. A dead one would be no suspect at all. */
const suspects = (game: Game, self: string, not: readonly string[], wanted: number): Seat[] => {
  const others = players(game).filter((s) => s.id !== self && !not.includes(s.id));
  const living = others.filter(isAlive);
  return living.length >= wanted ? living : [...living, ...others.filter((s) => !isAlive(s))].slice(0, wanted);
};

/** Two players for a Sage whose ability works: the Demon first, or a Recluse who passes for it, and then somebody else. */
export function trueSuspects(game: Game, self: string, registers: Registers, rng: Rng): string[] {
  const others = players(game).filter((s) => s.id !== self);
  const demon = others.find((s) => s.alive && isDemon(s.role)) ?? others.find((s) => isDemon(s.role));
  const recluse = others.filter((s) => isAlive(s) && mayMisregister(game, s, 'recluse') && registers.recluse);
  const match = pick([...(demon ? [demon] : []), ...recluse], rng);
  if (!match) return [];
  const decoy = pick(suspects(game, self, [match.id, ...(demon ? [demon.id] : [])], 1), rng) ?? demon;
  return decoy && decoy.id !== match.id ? [match.id, decoy.id] : [match.id];
}

/** Two for a Sage who is drunk or poisoned: neither of them is the Demon. */
export function falseSuspects(game: Game, self: string, rng: Rng): string[] {
  const demons = players(game).filter((s) => isDemon(s.role)).map((s) => s.id);
  return sample(suspects(game, self, demons, 2), 2, rng).map((s) => s.id);
}

export const falseRole = (truth: RoleId | null, acting: RoleId, enabled: ReadonlySet<RoleId>, rng: Rng): RoleId | null =>
  pick(
    [...enabled].filter((id) => id !== truth && id !== acting),
    rng,
  ) ?? null;
