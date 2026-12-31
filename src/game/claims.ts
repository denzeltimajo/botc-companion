import { encodeGuide, type GuideConfig } from './guideLink';
import { actingRole, knowsCharacter, players, seatById, seatName } from './seating';
import type { Game, RoleId, Seat } from './types';

/**
 * Which phone speaks for which player, and what it may see. This runs on the storyteller's phone only.
 * Players' phones ask, and are told nothing beyond the answer.
 */

export interface Claim {
  /** A secret the player's phone made up. It never reaches the other players. */
  device: string;
  /** This phone has been sent a character. From then on the name is its own, and it cannot take another. */
  kept: boolean;
}

/** By seat. A phone holds at most one. */
export type Claims = Readonly<Record<string, Claim>>;

/** Everything a player's phone knows about the table. */
export interface PlayerView {
  /** Names to choose from, in seat order. Empty for a phone that has one, because it is none of its business. */
  names: Array<{ id: string; name: string; free: boolean }>;
  you: {
    name: string;
    /** There is a character they have not seen yet. */
    waiting: boolean;
    /** They have seen one under this name, so it can no longer be given back. */
    kept: boolean;
  } | null;
  /** Nothing to wait for: players may look, or this one knows their character already. */
  dealt: boolean;
  /** They may look at their character again from the guide. */
  again: boolean;
  /** The players' guide, as in its link. */
  guide: string;
  /**
   * What everybody at the table is called, in seat order, so that the notepad can finish their names. The whole town knows that
   * much. Missing from a phone that has not been updated.
   */
  players?: string[];
}

export const seatOf = (claims: Claims, device: string): string | null => Object.keys(claims).find((id) => claims[id]!.device === device) ?? null;

/**
 * Whether this player still has to find out who they are. Before the first night that includes a character that was
 * swapped after they looked. Later on, changes are for the storyteller to tell, never for a phone to blurt out.
 */
export const awaitsCharacter = (game: Game, seat: Seat): boolean =>
  seat.role !== null && (game.stage === 'setup' ? !knowsCharacter(seat) : seat.told === null);

/** Until the storyteller says so, anything may still change, so no phone may see a character. */
export const mayLook = (game: Game): boolean => game.stage !== 'setup' || (game.mayLook && players(game).every((s) => s.role !== null));

/** A name nobody has taken, whose character nobody has looked at. */
export function isFree(game: Game, claims: Claims, seatId: string): boolean {
  const seat = seatById(game, seatId);
  return seat?.kind === 'player' && !claims[seatId] && awaitsCharacter(game, seat);
}

const without = (claims: Claims, seatId: string | null): Claims => Object.fromEntries(Object.entries(claims).filter(([id]) => id !== seatId));

/** Takes a name for a phone. Null when it may not have it. */
export function pickName(game: Game, claims: Claims, device: string, seatId: string): Claims | null {
  const held = seatOf(claims, device);
  if (held === seatId) return claims;
  if (held && claims[held]!.kept) return null;
  if (!isFree(game, claims, seatId)) return null;
  return { ...without(claims, held), [seatId]: { device, kept: false } };
}

/** Gives a name back, as long as its character has not been seen. */
export function dropName(claims: Claims, device: string): Claims {
  const held = seatOf(claims, device);
  return held && !claims[held]!.kept ? without(claims, held) : claims;
}

/** The storyteller puts a name back on the list, for example when someone tapped the wrong one. */
export const freeName = (claims: Claims, seatId: string): Claims => (claims[seatId] ? without(claims, seatId) : claims);

/** Forgets claims on seats that are gone. */
export function pruneClaims(game: Game, claims: Claims): Claims {
  const stays = Object.entries(claims).filter(([id]) => seatById(game, id)?.kind === 'player');
  return stays.length === Object.keys(claims).length ? claims : Object.fromEntries(stays);
}

/**
 * The character to send to a phone that asks for its own, and the claims after sending it. Null when it may not see one.
 * The first look is always allowed. Later ones are up to the storyteller, and show what the player was last told.
 */
export function lookUp(game: Game, claims: Claims, device: string, again: boolean): { role: RoleId; claims: Claims } | null {
  const held = seatOf(claims, device);
  const seat = seatById(game, held);
  if (!held || !seat) return null;
  const first = awaitsCharacter(game, seat);
  if (first && !mayLook(game)) return null;
  const role = first ? actingRole(seat) : again ? seat.told : null;
  return role ? { role, claims: { ...claims, [held]: { device, kept: true } } } : null;
}

export function viewFor(game: Game, claims: Claims, device: string, settings: { again: boolean; guide: GuideConfig }): PlayerView {
  const held = seatOf(claims, device);
  const seat = seatById(game, held);
  const everyone = players(game);
  const dealt = everyone.length > 0 && (mayLook(game) || (seat != null && knowsCharacter(seat)));
  return {
    names: seat || !dealt ? [] : everyone.map((s) => ({ id: s.id, name: seatName(game, s.id), free: isFree(game, claims, s.id) })),
    you: seat ? { name: seatName(game, seat.id), waiting: awaitsCharacter(game, seat), kept: claims[seat.id]!.kept } : null,
    dealt,
    again: settings.again && seat != null && seat.told !== null,
    guide: encodeGuide(settings.guide),
    players: seat && settings.guide.notes ? everyone.map((s) => seatName(game, s.id)) : [],
  };
}
