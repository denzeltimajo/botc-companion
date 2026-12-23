import type { RoleId, Team } from './types';

/**
 * One thing to show a woken player, on the storyteller's phone or on the public screen.
 * Replaces pointing, finger numbers and thumbs up or down. Seats are referenced by id.
 */
export type ShowCard =
  | { kind: 'text'; lead: string; note?: string }
  /** `own` is for the player's own character, and adds which side they are on. */
  | { kind: 'role'; lead: string; role: RoleId; note?: string; own?: true }
  | { kind: 'roles'; lead: string; roles: RoleId[] }
  /** `team` colors the seats. Only for cards that already say which team they are on, never for "one of these two". */
  | { kind: 'seats'; lead: string; seats: string[]; role?: RoleId; team?: Team }
  | { kind: 'number'; n: number; note: string }
  | { kind: 'yesno'; yes: boolean; note: string; seats?: string[] }
  /** `picked` is who the storyteller has tapped so far, so the player can check it on the public screen. */
  | { kind: 'choose'; lead: string; count: number; blocked: string[]; picked?: string[] }
  | { kind: 'grimoire' };
