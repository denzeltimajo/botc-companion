import { and } from './acts/act';
import { uid } from './random';
import { isDemon, isMinion, roleName } from './roles';
import {
  actingRole,
  alivePlayers,
  can,
  gainOf,
  hasSign,
  hasSpent,
  holds,
  isGood,
  isImpaired,
  livingNeighbors,
  players,
  seatById,
  seatName,
  survivors,
  working,
} from './seating';
import type { Game, RoleId, Seat, Token, TokenKind } from './types';

/** State changes shared by the night and the day. All of them edit the game in place (immer draft). */

export const TOKEN_LABEL: Record<TokenKind, string> = {
  poisoned: 'Poisoned',
  protected: 'Protected',
  herring: 'Red herring',
  master: 'Master',
  townsfolk: 'Clue',
  outsider: 'Clue',
  minion: 'Clue',
  wrong: 'False clue',
  executed: 'Executed',
  spent: 'No ability',
  newdemon: 'New Demon',
  custom: 'Note',
  drunk: 'Drunk',
  safe: 'Safe tonight',
  pardoned: 'Survives execution',
  grandchild: 'Grandchild',
  exorcised: 'Exorcised',
  gossiped: 'True gossip',
  cursed: 'Moonchild’s choice',
  undead: 'Seems dead',
  friend: 'Ogre’s friend',
  gained: 'Chosen ability',
  gift: 'From the Boffin',
};

/** The two players somebody was shown on the first night. Next to a name, that only makes sense with whose clue it is. */
const CLUES: readonly TokenKind[] = ['townsfolk', 'outsider', 'minion', 'wrong'];

/** What the signs at one seat say. Whatever is the same for several of them is said once. */
export function tokenLabels(tokens: readonly Token[]): string[] {
  const said = new Map<string, Set<RoleId>>();
  for (const { kind, source, label } of tokens) {
    const text = label?.trim() || (kind === 'gained' && source ? `Also the ${roleName(source)}` : TOKEN_LABEL[kind]);
    const whose = said.get(text) ?? new Set();
    if (source && CLUES.includes(kind)) whose.add(source);
    said.set(text, whose);
  }
  return [...said].map(([text, whose]) => (whose.size > 0 ? `${text} for ${and([...whose].map((role) => `the ${roleName(role)}`))}` : text));
}

export const tokenLabel = (token: Token): string => tokenLabels([token])[0]!;

export function placeToken(
  game: Game,
  seatId: string,
  kind: TokenKind,
  source: RoleId | null,
  options: { void?: boolean; label?: string; by?: string; until?: number } = {},
): void {
  const seat = seatById(game, seatId);
  if (!seat) return;
  seat.tokens.push({
    id: uid(),
    kind,
    source,
    ...(options.label ? { label: options.label } : {}),
    ...(options.void ? { void: true } : {}),
    ...(options.by ? { by: options.by } : {}),
    ...(options.until ? { until: options.until } : {}),
  });
}

export function clearTokens(game: Game, test: (token: Token) => boolean): void {
  for (const seat of game.seats) if (seat.tokens.some(test)) seat.tokens = seat.tokens.filter((t) => !test(t));
}

export function stamp(game: Game): string {
  if (game.stage === 'night') return `Night ${game.cycle}`;
  if (game.stage === 'day') return `Day ${game.cycle}`;
  return game.stage === 'over' ? 'End' : 'Setup';
}

export function log(game: Game, text: string): void {
  game.log.push({ id: uid(), when: stamp(game), text });
}

/** Whatever this player keeps going ends, because they have died or are somebody else now. */
function endAbility(game: Game, seat: Seat): void {
  // Older saved games do not say who placed a sign.
  const old = seat.role === 'poisoner' ? 'poisoned' : seat.role === 'butler' ? 'master' : null;
  clearTokens(game, (t) => (t.by === seat.id && t.kind !== 'gained') || (t.by === undefined && t.kind === old));
}

// The Philosopher ---------------------------------------------------------------------------------

/** Whoever really has the character that a Philosopher has chosen is drunk, for as long as the Philosopher is neither dead, drunk nor poisoned. */
function muddle(game: Game, philosopher: Seat): void {
  const gain = gainOf(philosopher);
  if (!gain || gain.void || !philosopher.alive) return;
  for (const seat of players(game))
    if (seat.role === gain.source && !seat.tokens.some((t) => isMuddle(t) && t.by === philosopher.id)) placeToken(game, seat.id, 'drunk', 'philosopher', { by: philosopher.id });
}
const isMuddle = (token: Token): boolean => token.kind === 'drunk' && token.source === 'philosopher';

/** A Philosopher has this character's ability from now on. `idle` if they were drunk or poisoned when they chose it, so it does nothing. */
export function gain(game: Game, seatId: string, role: RoleId, idle = false): void {
  const seat = seatById(game, seatId);
  if (!seat) return;
  loseGain(game, seat);
  placeToken(game, seatId, 'gained', role, { void: idle, by: seatId });
  muddle(game, seat);
}

/** As if they had never chosen anything. */
export function loseGain(game: Game, seat: Seat): void {
  const before = gainOf(seat);
  if (!before) return;
  // Whatever they have done with it ends as well, and can be done once more if they choose the same again.
  seat.tokens = seat.tokens.filter((t) => t.id !== before.id && !(t.kind === 'spent' && t.source === before.source));
  clearTokens(game, (t) => t.by === seat.id && (t.source === before.source || t.source === 'philosopher'));
}

/** Somebody has another character now. That can be one a Philosopher has chosen, or not be one any more. */
export function settleMuddle(game: Game, seat: Seat): void {
  seat.tokens = seat.tokens.filter((t) => !isMuddle(t));
  for (const other of players(game)) muddle(game, other);
}

/** Somebody other than the original Demon becomes the Demon. */
export function becomeDemon(game: Game, seatId: string, role: RoleId = 'imp'): void {
  const seat = seatById(game, seatId);
  if (!seat) return;
  const before = seat.role;
  endAbility(game, seat);
  seat.role = role;
  seat.believes = null;
  placeToken(game, seatId, 'newdemon', before === 'scarletwoman' ? 'scarletwoman' : 'imp');
  game.pendingDemon = seatId;
  log(game, `${seatName(game, seatId)} (${before ? roleName(before) : 'no character'}) became the ${roleName(role)}.`);
}

/** The Scarlet Woman takes over when five or more were alive just before the Demon died. */
export const scarletHeir = (game: Game, aliveBefore: number): Seat | undefined => (aliveBefore >= 5 ? working(game, 'scarletwoman')[0] : undefined);

// Dying -------------------------------------------------------------------------------------------

/** What would kill somebody. An Assassin gets past everything. */
export type Cause = 'demon' | 'execution' | 'ability' | 'assassin';

/** What keeps somebody alive all the same. */
export type Shield = 'dead' | 'protected' | 'soldier' | 'safe' | 'sailor' | 'tealady' | 'pardoned' | 'fool';

/** Everybody next to a Tea Lady whose living neighbors are both good. */
export const teaLadyGuards = (game: Game): string[] =>
  working(game, 'tealady').flatMap((lady) => {
    const around = livingNeighbors(game, lady.id);
    return around.length > 0 && around.every(isGood) ? around.map((s) => s.id) : [];
  });

export function shieldOf(game: Game, seat: Seat, cause: Cause): Shield | null {
  if (!seat.alive) return 'dead';
  if (cause === 'assassin') return null;
  if (cause === 'demon' && hasSign(game, seat, 'protected')) return 'protected';
  if (cause === 'demon' && can(game, seat, 'soldier')) return 'soldier';
  if (game.stage === 'night' && hasSign(game, seat, 'safe')) return 'safe';
  if (can(game, seat, 'sailor')) return 'sailor';
  if (teaLadyGuards(game).includes(seat.id)) return 'tealady';
  if (cause === 'execution' && hasSign(game, seat, 'pardoned')) return 'pardoned';
  // Last, because it is only used up if nothing else has helped.
  if (can(game, seat, 'fool') && !hasSpent(seat, 'fool')) return 'fool';
  return null;
}

/** A Zombuul survives their first death, and everybody takes them for dead. */
export const wouldFeign = (game: Game, seat: Seat, cause: Cause): boolean =>
  seat.role === 'zombuul' && seat.alive && !seat.feigns && cause !== 'assassin' && !isImpaired(game, seat);

/** Written down as a death, whether it is one or only looks like it. */
function report(game: Game, seat: Seat): void {
  seat.ghostVote = true;
  if (game.stage === 'night') {
    if (!game.night.deaths.includes(seat.id)) game.night.deaths.push(seat.id);
  } else {
    seat.shownDead = true;
    if (game.stage === 'day') game.day.deaths = [...(game.day.deaths ?? []).filter((id) => id !== seat.id), seat.id];
  }
}

function markDead(game: Game, seat: Seat): void {
  seat.alive = false;
  if (seat.feigns) {
    delete seat.feigns;
    seat.tokens = seat.tokens.filter((t) => t.kind !== 'undead');
  }
  report(game, seat);
  // Abilities stop the moment their owner dies.
  endAbility(game, seat);
}

export function feign(game: Game, seatId: string): void {
  const seat = seatById(game, seatId);
  if (!seat?.alive || seat.feigns) return;
  seat.feigns = true;
  placeToken(game, seatId, 'undead', 'zombuul');
  report(game, seat);
}

/** Dead, whatever might have kept them alive. The storyteller's word is enough. */
export function killSeat(game: Game, seatId: string): void {
  const seat = seatById(game, seatId);
  if (!seat?.alive) return;
  const aliveBefore = survivors(game).length;
  markDead(game, seat);
  if (isDemon(seat.role)) {
    const heir = scarletHeir(game, aliveBefore);
    if (heir) becomeDemon(game, heir.id, seat.role);
  }
}

/** Somebody has died tonight, and it was the Demon. A Sage has to be told about it. */
export function blameDemon(game: Game, seatId: string): void {
  if (game.stage === 'night') game.night.byDemon = [...notBy(game, seatId), seatId];
}
const notBy = (game: Game, seatId: string): string[] => (game.night.byDemon ?? []).filter((id) => id !== seatId);

/** Grandmothers who lose their grandchild to the Demon along with this player. */
export const grandmothersOf = (game: Game, seatId: string): Seat[] =>
  working(game, 'grandmother').filter((s) => s.id !== seatId && seatById(game, seatId)?.tokens.some((t) => t.kind === 'grandchild' && (t.by === undefined || t.by === s.id) && holds(game, t)));

/** Something would kill this player. Says who has died in the end, as far as anybody can see. */
export function strike(game: Game, seatId: string, cause: Cause): string[] {
  const seat = seatById(game, seatId);
  if (!seat) return [];
  const shield = shieldOf(game, seat, cause);
  if (shield === 'fool') placeToken(game, seatId, 'spent', 'fool');
  if (shield) return [];
  // Before anybody is dead, because a dead Grandmother cannot grieve.
  const grieving = cause === 'demon' ? grandmothersOf(game, seatId).map((s) => s.id) : [];
  if (wouldFeign(game, seat, cause)) feign(game, seatId);
  else killSeat(game, seatId);
  if (cause === 'demon') blameDemon(game, seatId);
  return [seatId, ...grieving.flatMap((id) => strike(game, id, 'ability'))];
}

/** Alive again, and nobody is to notice before the morning. */
export function resurrect(game: Game, seatId: string): void {
  const seat = seatById(game, seatId);
  if (!seat || seat.alive) return;
  seat.alive = true;
  seat.ghostVote = true;
  // An ability that works only once can be used once more, and a Philosopher can choose again.
  loseGain(game, seat);
  const own = actingRole(seat);
  seat.tokens = seat.tokens.filter((t) => !(t.kind === 'spent' && t.source === own) && t.kind !== 'executed');
  if (game.stage !== 'night') {
    seat.shownDead = false;
    return;
  }
  if (!seat.shownDead) {
    game.night.deaths = game.night.deaths.filter((id) => id !== seatId);
    if (game.night.byDemon) game.night.byDemon = notBy(game, seatId);
  } else game.night.revived = [...(game.night.revived ?? []).filter((id) => id !== seatId), seatId];
}

/** The storyteller takes a death back. */
export function reviveSeat(game: Game, seatId: string): void {
  const seat = seatById(game, seatId);
  if (!seat) return;
  seat.alive = true;
  if (seat.feigns) delete seat.feigns;
  seat.tokens = seat.tokens.filter((t) => t.kind !== 'undead');
  seat.shownDead = false;
  seat.ghostVote = true;
  game.night.deaths = game.night.deaths.filter((id) => id !== seatId);
  if (game.night.byDemon) game.night.byDemon = notBy(game, seatId);
  if (game.day.deaths) game.day.deaths = game.day.deaths.filter((id) => id !== seatId);
  muddle(game, seat);
}

// The Demon ---------------------------------------------------------------------------------------

export type Attack =
  /** Nobody dies. `goon`: they had just been made drunk by the Goon. */
  | { kind: 'none'; why: 'impaired' | 'goon' | Shield }
  | { kind: 'dies' }
  | { kind: 'mayor'; candidates: string[] }
  | { kind: 'passes'; heirs: string[]; forced: boolean };

/** What the Demon's choice does tonight, before any storyteller decision. */
export function resolveAttack(game: Game, demonId: string, targetId: string): Attack {
  const demon = seatById(game, demonId);
  const target = seatById(game, targetId);
  if (!demon || !target || isImpaired(game, demon)) return { kind: 'none', why: 'impaired' };
  const shield = shieldOf(game, target, 'demon');
  if (shield) return { kind: 'none', why: shield };
  if (demonId === targetId && demon.role === 'imp') {
    const forced = scarletHeir(game, survivors(game).length);
    if (forced) return { kind: 'passes', heirs: [forced.id], forced: true };
    const minions = alivePlayers(game).filter((s) => isMinion(s.role));
    return { kind: 'passes', heirs: minions.map((s) => s.id), forced: false };
  }
  if (can(game, target, 'mayor')) {
    const candidates = alivePlayers(game).filter((s) => s.id !== targetId && s.id !== demonId && shieldOf(game, s, 'demon') === null);
    return { kind: 'mayor', candidates: candidates.map((s) => s.id) };
  }
  return { kind: 'dies' };
}

/** The Imp chose itself: it dies and the chosen Minion takes over. */
export function passDemon(game: Game, impId: string, heir: string | null): void {
  const imp = seatById(game, impId);
  if (!imp?.alive) return;
  markDead(game, imp);
  if (heir) becomeDemon(game, heir, imp.role ?? 'imp');
}

/** Whether somebody died by day. Decides what a Zombuul does. */
export const diedToday = (game: Game): string[] => game.day.deaths ?? (game.day.execution?.died && game.day.execution.seat ? [game.day.execution.seat] : []);
