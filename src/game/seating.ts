import { isEvilTeam, teamOf } from './roles';
import type { Game, RoleId, Seat } from './types';

export const isPlayer = (seat: Seat): boolean => seat.kind === 'player';
export const players = (game: Game): Seat[] => game.seats.filter(isPlayer);
export const alivePlayers = (game: Game): Seat[] => players(game).filter((s) => s.alive);

export const seatById = (game: Game, id: string | null | undefined): Seat | undefined =>
  id == null ? undefined : game.seats.find((s) => s.id === id);

export const seatName = (game: Game, id: string | null | undefined): string => {
  const seat = seatById(game, id);
  if (!seat) return 'Nobody';
  return seat.name.trim() || `Seat ${game.seats.indexOf(seat) + 1}`;
};

/** The character whose turn this player takes at night. A Drunk acts as who they think they are. */
export const actingRole = (seat: Seat): RoleId | null =>
  seat.role === 'drunk' ? (seat.believes ?? null) : seat.role;

/** Whether this player has seen the character they have now. Swapping it by hand means showing it again. */
export const knowsCharacter = (seat: Seat): boolean => seat.told !== null && seat.told === actingRole(seat);

export const isEvil = (seat: Seat): boolean => seat.role !== null && isEvilTeam(teamOf(seat.role));

export const isPoisoned = (seat: Seat): boolean => seat.tokens.some((t) => t.kind === 'poisoned' && !t.void);

/** Drunk or poisoned: the ability does not work and information may be false. */
export const isImpaired = (seat: Seat): boolean => seat.role === 'drunk' || isPoisoned(seat);

export const isProtected = (seat: Seat): boolean => seat.tokens.some((t) => t.kind === 'protected' && !t.void);

/** Players clockwise from (not including) the given seat, ending just before it. Skips empty chairs. */
export function clockwiseFrom(game: Game, id: string): Seat[] {
  const ring = players(game);
  const at = ring.findIndex((s) => s.id === id);
  if (at < 0) return [];
  return [...ring.slice(at + 1), ...ring.slice(0, at)];
}

/** Nearest living player on each side. Empty when nobody else is alive. */
export function livingNeighbors(game: Game, id: string): Seat[] {
  const others = clockwiseFrom(game, id).filter((s) => s.alive);
  if (others.length === 0) return [];
  if (others.length === 1) return [others[0]!];
  return [others[others.length - 1]!, others[0]!];
}

export const aliveDemon = (game: Game): Seat | undefined =>
  players(game).find((s) => s.alive && s.role !== null && teamOf(s.role) === 'demon');
