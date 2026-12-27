import { chance, pick, sample, type Rng } from './random';
import { ROLES, isDemon, isEvilTeam, teamOf } from './roles';
import { isEvil, isImpaired, livingNeighbors, players, seatById } from './seating';
import { rolesInPlay } from './setup';
import type { Game, PairRole, Registers, RoleId, Seat, Team } from './types';

/** What the information characters learn, true or false. */

export const rollRegisters = (rng: Rng): Registers => ({ recluse: chance(0.5, rng), spy: chance(0.5, rng) });

/** The Recluse and the Spy only misregister while their own ability works. */
export const mayMisregister = (game: Game, seat: Seat, role: 'recluse' | 'spy'): boolean => seat.role === role && !isImpaired(game, seat);

export function readsEvil(game: Game, seat: Seat, registers: Registers): boolean {
  if (mayMisregister(game, seat, 'recluse')) return registers.recluse;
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
export function falseNumber(truth: number, max: number, rng: Rng): number {
  const options = Array.from({ length: Math.max(1, max) + 1 }, (_, n) => n).filter((n) => n !== truth);
  return pick(options, rng) ?? truth;
}

/** With n evil players in the circle there can be at most n - 1 neighboring pairs. */
export const chefCeiling = (game: Game): number => Math.max(1, players(game).filter(isEvil).length - 1);

export const falseRole = (truth: RoleId | null, acting: RoleId, enabled: ReadonlySet<RoleId>, rng: Rng): RoleId | null =>
  pick(
    [...enabled].filter((id) => id !== truth && id !== acting),
    rng,
  ) ?? null;
