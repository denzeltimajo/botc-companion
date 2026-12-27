import { alignmentOf, isDemon } from './roles';
import type { Alignment, Game, RoleId, Seat, Token, TokenKind } from './types';

export const isPlayer = (seat: Seat): boolean => seat.kind === 'player';
export const players = (game: Game): Seat[] => game.seats.filter(isPlayer);

/** Alive as far as anybody can tell. A Zombuul who has died once is not, and counts as dead for every rule but one: see `survivors`. */
export const isAlive = (seat: Seat): boolean => seat.alive && !seat.feigns;
export const alivePlayers = (game: Game): Seat[] => players(game).filter(isAlive);

/** Everybody who is really alive. Evil only wins once there are two of them left. */
export const survivors = (game: Game): Seat[] => players(game).filter((s) => s.alive);

export const seatById = (game: Game, id: string | null | undefined): Seat | undefined =>
  id == null ? undefined : game.seats.find((s) => s.id === id);

export const seatName = (game: Game, id: string | null | undefined): string => {
  const seat = seatById(game, id);
  if (!seat) return 'Nobody';
  return seat.name.trim() || `Seat ${game.seats.indexOf(seat) + 1}`;
};

/** Shown in seat order, so that the order never says more than the names do. */
export const inSeatOrder = (game: Game, ids: readonly string[]): string[] => game.seats.filter((s) => ids.includes(s.id)).map((s) => s.id);

/** Players who are not who they think they are. */
export const isMistaken = (seat: Seat): boolean => seat.role === 'drunk' || seat.role === 'lunatic';

/** Who this player thinks they are. That is who they are shown, and for a Drunk also whose turn they take at night. */
export const actingRole = (seat: Seat): RoleId | null => (isMistaken(seat) ? (seat.believes ?? null) : seat.role);

/** Whether this player has seen the character they have now. Swapping it by hand means showing it again. */
export const knowsCharacter = (seat: Seat): boolean => seat.told !== null && seat.told === actingRole(seat);

/** Whose side this player is on. That can change without their character changing. */
export const sideOf = (seat: Seat): Alignment => seat.turned ?? (seat.role ? alignmentOf(seat.role) : 'good');
export const isEvil = (seat: Seat): boolean => seat.role !== null && sideOf(seat) === 'evil';
export const isGood = (seat: Seat): boolean => seat.role !== null && sideOf(seat) === 'good';

// What is the matter with somebody ----------------------------------------------------------------

/**
 * Whether a sign has any effect right now. Many only last for as long as the ability they come from: until its owner dies,
 * or while its owner is not drunk or poisoned. `asking` lists who is being looked at already, because two players can keep
 * each other from acting. Nobody could say who was first then, so both do.
 */
export function holds(game: Game, token: Token, asking: readonly string[] = []): boolean {
  if (token.void) return false;
  if (!token.by || asking.includes(token.by)) return true;
  const source = seatById(game, token.by);
  return source !== undefined && source.alive && weaknessOf(game, source, asking) === null;
}

/** What keeps somebody's ability from working. What they learn may be false then, and what they do has no effect. */
export function weaknessOf(game: Game, seat: Seat, asking: readonly string[] = []): 'drunk' | 'poisoned' | null {
  if (seat.role === 'drunk') return 'drunk';
  const found = seat.tokens.find((t) => (t.kind === 'poisoned' || t.kind === 'drunk') && holds(game, t, [...asking, seat.id]));
  return found ? (found.kind === 'poisoned' ? 'poisoned' : 'drunk') : null;
}
export const isImpaired = (game: Game, seat: Seat): boolean => weaknessOf(game, seat) !== null;

export const hasSign = (game: Game, seat: Seat, kind: TokenKind): boolean => seat.tokens.some((t) => t.kind === kind && holds(game, t));

/** Has used up an ability that only works once. */
export const hasSpent = (seat: Seat, source: RoleId): boolean => seat.tokens.some((t) => t.kind === 'spent' && t.source === source);

/** Everybody with this character whose ability works right now. */
export const working = (game: Game, role: RoleId): Seat[] => players(game).filter((s) => s.role === role && s.alive && !isImpaired(game, s));

// Around the table --------------------------------------------------------------------------------

/** Players clockwise from (not including) the given seat, ending just before it. Skips gaps. */
export function clockwiseFrom(game: Game, id: string): Seat[] {
  const ring = players(game);
  const at = ring.findIndex((s) => s.id === id);
  if (at < 0) return [];
  return [...ring.slice(at + 1), ...ring.slice(0, at)];
}

/** Nearest living player on each side. Empty when nobody else is alive. */
export function livingNeighbors(game: Game, id: string): Seat[] {
  const others = clockwiseFrom(game, id).filter(isAlive);
  if (others.length === 0) return [];
  if (others.length === 1) return [others[0]!];
  return [others[others.length - 1]!, others[0]!];
}

/** The Demon, as long as it really lives. */
export const aliveDemon = (game: Game): Seat | undefined => players(game).find((s) => s.alive && isDemon(s.role));
