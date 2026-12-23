import { uid } from './random';
import { alivePlayers, isImpaired, isPoisoned, isProtected, players, seatById, seatName } from './seating';
import { roleName, teamOf } from './roles';
import type { Game, RoleId, Seat, Token, TokenKind } from './types';

/** State changes shared by the night and the day. All of them edit the game in place (immer draft). */

export const TOKEN_LABEL: Record<TokenKind, string> = {
  poisoned: 'Poisoned',
  protected: 'Protected',
  herring: 'Red herring',
  master: 'Master',
  townsfolk: 'Townsfolk',
  outsider: 'Outsider',
  minion: 'Minion',
  wrong: 'Wrong',
  executed: 'Executed',
  spent: 'No ability',
  newdemon: 'New Demon',
  custom: 'Note',
};

export const tokenLabel = (token: Token): string => token.label?.trim() || TOKEN_LABEL[token.kind];

export function placeToken(
  game: Game,
  seatId: string,
  kind: TokenKind,
  source: RoleId | null,
  options: { void?: boolean; label?: string } = {},
): void {
  const seat = seatById(game, seatId);
  if (!seat) return;
  seat.tokens.push({
    id: uid(),
    kind,
    source,
    ...(options.label ? { label: options.label } : {}),
    ...(options.void ? { void: true } : {}),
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

/** Someone other than the original Demon becomes the Imp. */
export function becomeDemon(game: Game, seatId: string): void {
  const seat = seatById(game, seatId);
  if (!seat) return;
  const before = seat.role;
  if (before === 'poisoner') clearTokens(game, (t) => t.kind === 'poisoned');
  seat.role = 'imp';
  seat.believes = null;
  placeToken(game, seatId, 'newdemon', before === 'scarletwoman' ? 'scarletwoman' : 'imp');
  game.pendingDemon = seatId;
  log(game, `${seatName(game, seatId)} (${before ? roleName(before) : 'no character'}) became the Imp.`);
}

/** The Scarlet Woman takes over when five or more were alive just before the Demon died. */
export const scarletHeir = (game: Game, aliveBefore: number): Seat | undefined =>
  aliveBefore >= 5 ? players(game).find((s) => s.role === 'scarletwoman' && s.alive && !isImpaired(s)) : undefined;

function markDead(game: Game, seat: Seat): void {
  seat.alive = false;
  seat.ghostVote = true;
  if (game.stage === 'night') {
    if (!game.night.deaths.includes(seat.id)) game.night.deaths.push(seat.id);
  } else {
    seat.shownDead = true;
  }
  // These abilities stop the moment their owner dies.
  if (seat.role === 'poisoner') clearTokens(game, (t) => t.kind === 'poisoned');
  if (seat.role === 'butler') clearTokens(game, (t) => t.kind === 'master');
}

export function killSeat(game: Game, seatId: string): void {
  const seat = seatById(game, seatId);
  if (!seat?.alive) return;
  const aliveBefore = alivePlayers(game).length;
  markDead(game, seat);
  if (seat.role === 'imp') {
    const heir = scarletHeir(game, aliveBefore);
    if (heir) becomeDemon(game, heir.id);
  }
}

export function reviveSeat(game: Game, seatId: string): void {
  const seat = seatById(game, seatId);
  if (!seat) return;
  seat.alive = true;
  seat.shownDead = false;
  seat.ghostVote = true;
  game.night.deaths = game.night.deaths.filter((id) => id !== seatId);
}

export type Attack =
  | { kind: 'none'; why: 'impaired' | 'dead' | 'protected' | 'soldier' }
  | { kind: 'dies' }
  | { kind: 'mayor'; candidates: string[] }
  | { kind: 'passes'; heirs: string[]; forced: boolean };

/** What the Imp's choice does tonight, before any storyteller decision. */
export function resolveAttack(game: Game, impId: string, targetId: string): Attack {
  const imp = seatById(game, impId);
  const target = seatById(game, targetId);
  if (!imp || !target || isImpaired(imp)) return { kind: 'none', why: 'impaired' };
  if (!target.alive) return { kind: 'none', why: 'dead' };
  if (isProtected(target)) return { kind: 'none', why: 'protected' };
  if (impId === targetId) {
    const forced = scarletHeir(game, alivePlayers(game).length);
    if (forced) return { kind: 'passes', heirs: [forced.id], forced: true };
    const minions = alivePlayers(game).filter((s) => s.role !== null && teamOf(s.role) === 'minion');
    return { kind: 'passes', heirs: minions.map((s) => s.id), forced: false };
  }
  if (target.role === 'soldier' && !isPoisoned(target)) return { kind: 'none', why: 'soldier' };
  if (target.role === 'mayor' && !isPoisoned(target)) {
    const candidates = alivePlayers(game).filter(
      (s) => s.id !== targetId && s.id !== impId && !isProtected(s) && !(s.role === 'soldier' && !isPoisoned(s)),
    );
    return { kind: 'mayor', candidates: candidates.map((s) => s.id) };
  }
  return { kind: 'dies' };
}

/** The Imp chose itself: it dies and the chosen Minion takes over. */
export function passDemon(game: Game, impId: string, heir: string | null): void {
  const imp = seatById(game, impId);
  if (!imp?.alive) return;
  markDead(game, imp);
  if (heir) becomeDemon(game, heir);
}
