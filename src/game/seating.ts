import { alignmentOf, isDemon, roleName } from './roles';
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

/** Take the turns of a character they only believe they are. Whatever they do has no effect. */
export const isDupe = (seat: Seat): boolean => seat.role === 'drunk' || seat.role === 'marionette';

/** Players who are not who they think they are. */
export const isMistaken = (seat: Seat): boolean => isDupe(seat) || seat.role === 'lunatic';

/** Who this player thinks they are, and so who they are shown. */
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
  // What a Philosopher has chosen can be of use after their death.
  if (!source || (!source.alive && token.kind !== 'gained')) return false;
  // Whoever has made themselves drunk is, for as long as it lasts.
  if (token.kind === 'drunk' && source.tokens.some((t) => t.id === token.id)) return true;
  if (token.source && isGift(source, token.source)) return isGranted(game, source, token.source, asking) && !isSour(source, token.source);
  return weaknessOf(game, source, asking) === null;
}

/** What keeps somebody's ability from working. What they learn may be false then, and what they do has no effect. */
export function weaknessOf(game: Game, seat: Seat, asking: readonly string[] = []): 'drunk' | 'poisoned' | null {
  if (isDupe(seat)) return 'drunk';
  const found = seat.tokens.find((t) => (t.kind === 'poisoned' || t.kind === 'drunk') && !(t.by === seat.id && t.source && isGift(seat, t.source)) && holds(game, t, [...asking, seat.id]));
  return found ? (found.kind === 'poisoned' ? 'poisoned' : 'drunk') : null;
}
export const isImpaired = (game: Game, seat: Seat): boolean => weaknessOf(game, seat) !== null;

export const hasSign = (game: Game, seat: Seat, kind: TokenKind): boolean => seat.tokens.some((t) => t.kind === kind && holds(game, t));

/** Has used up an ability that only works once. */
export const hasSpent = (seat: Seat, source: RoleId): boolean => seat.tokens.some((t) => t.kind === 'spent' && t.source === source);

// The Boffin --------------------------------------------------------------------------------------

/** A good character's ability that a Demon has on top of their own. */
const isGift = (seat: Seat, role: RoleId): boolean => isDemon(seat.role) && role !== seat.role;

/** A gift that would make its owner drunk only spoils itself. The Demon goes on being the Demon. */
const isSour = (seat: Seat, role: RoleId): boolean => seat.tokens.some((t) => t.kind === 'drunk' && t.by === seat.id && t.source === role && !t.void);

/**
 * The ability that this player has thanks to a Boffin. Only the Demon does, whether drunk, poisoned or neither, but only as
 * long as the Boffin is alive, sober and healthy. If there are several Demons, one of them has it.
 */
export function giftOf(game: Game, seat: Seat, asking: readonly string[] = []): RoleId | null {
  if (!game.gift || !isDemon(seat.role)) return null;
  const owner = aliveDemon(game) ?? players(game).find((s) => isDemon(s.role));
  if (owner?.id !== seat.id) return null;
  return players(game).some((s) => s.role === 'boffin' && s.alive && (asking.includes(s.id) || weaknessOf(game, s, asking) === null)) ? game.gift : null;
}

/** Has this from a Boffin. If that is the ability of the Philosopher, it comes with whatever they have chosen. */
function isGranted(game: Game, seat: Seat, role: RoleId, asking: readonly string[] = []): boolean {
  const gift = giftOf(game, seat, asking);
  return gift !== null && (gift === role || (gift === 'philosopher' && gainOf(seat)?.source === role));
}

// The Philosopher ---------------------------------------------------------------------------------

/** The sign of an ability that a Philosopher has chosen. It is there once they have, even if it does nothing for them. */
export const gainOf = (seat: Seat): Token | undefined => seat.tokens.find((t) => t.kind === 'gained');

/**
 * Whose ability somebody has chosen who is the Philosopher, or only thinks so. They are woken for it in any case, because
 * nobody is to notice that it does not work.
 */
export const chosenBy = (seat: Seat): RoleId | null => (actingRole(seat) === 'philosopher' ? (gainOf(seat)?.source ?? null) : null);

/** Really is the Philosopher, and has this ability since they have chosen it. */
const hasGained = (seat: Seat, role: RoleId): boolean => seat.role === 'philosopher' && gainOf(seat)?.source === role;

/** Has chosen an ability tonight. What others only do on the first night happens for them now. */
export const choseTonight = (game: Game, seat: Seat): boolean => gainOf(seat) !== undefined && game.memory?.[`philosopher:${seat.id}`]?.cycle === game.cycle;

// What somebody can do ----------------------------------------------------------------------------

/** Has this character's ability, be it their own, a gift, or what they have chosen. Their own may not work right now. */
export const has = (game: Game, seat: Seat, role: RoleId): boolean => seat.role === role || hasGained(seat, role) || isGranted(game, seat, role);

/** Has this character's ability, and it works. */
export function can(game: Game, seat: Seat, role: RoleId): boolean {
  if (seat.role === role) return !isImpaired(game, seat);
  if (hasGained(seat, role)) return !gainOf(seat)!.void && !isImpaired(game, seat);
  return isGranted(game, seat, role) && !isSour(seat, role);
}

/**
 * “Ana is the Virgin”. About a Demon who only has it from the Boffin, “Ana, the Demon, has the ability of the Virgin”, and the
 * same about a Philosopher.
 */
export const isThe = (game: Game, seat: Seat, role: RoleId): string =>
  `${seatName(game, seat.id)}${seat.role === role ? ' is' : `, the ${hasGained(seat, role) ? 'Philosopher' : 'Demon'}, has the ability of`} the ${roleName(role)}`;

/** Why an ability of theirs does not work, to go after “but”. */
export const flawOf = (game: Game, seat: Seat, role: RoleId): string => weaknessOf(game, seat) ?? (hasGained(seat, role) ? 'chose it while drunk or poisoned' : 'drunk');

/**
 * Whoever may pass for somebody else right now, and as which of the two: the Recluse for evil, the Spy for good. A Philosopher
 * can have the ability of the Recluse. A Demon who has it from the Boffin is evil anyway.
 */
export const disguiseOf = (game: Game, seat: Seat): 'recluse' | 'spy' | null =>
  seat.role === 'spy' ? (isImpaired(game, seat) ? null : 'spy') : (seat.role === 'recluse' || hasGained(seat, 'recluse')) && can(game, seat, 'recluse') ? 'recluse' : null;

/** Everybody with this character's ability for whom it works right now. */
export const working = (game: Game, role: RoleId): Seat[] => players(game).filter((s) => s.alive && can(game, s, role));

// Around the table --------------------------------------------------------------------------------

/** Players clockwise from (not including) the given seat, ending just before it. Skips gaps. */
export function clockwiseFrom(game: Game, id: string): Seat[] {
  const ring = players(game);
  const at = ring.findIndex((s) => s.id === id);
  if (at < 0) return [];
  return [...ring.slice(at + 1), ...ring.slice(0, at)];
}

/** How many seats it is from one player to another, the shorter way round. Neighbors are one step apart, and gaps do not count. */
export function stepsBetween(game: Game, a: string, b: string): number {
  const ring = players(game);
  const apart = Math.abs(ring.findIndex((s) => s.id === a) - ring.findIndex((s) => s.id === b));
  return Math.min(apart, ring.length - apart);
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
