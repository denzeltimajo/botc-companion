import type { RoleId } from './types';

/**
 * One thing to show a woken player, on the storyteller's phone or on the public screen.
 * Replaces pointing, finger numbers and thumbs up or down. Seats are referenced by id.
 */
export type ShowCard =
  | { kind: 'text'; lead: string; note?: string }
  /** `own` is for the player's own character, and adds which side they are on. */
  | { kind: 'role'; lead: string; role: RoleId; note?: string; own?: true }
  | { kind: 'roles'; lead: string; roles: RoleId[] }
  | { kind: 'seats'; lead: string; seats: string[]; role?: RoleId }
  | { kind: 'number'; n: number; note: string }
  | { kind: 'yesno'; yes: boolean; note: string; seats?: string[] }
  /**
   * `picked` is who the storyteller has tapped so far, so the player can check it on the public screen. An optional one can be
   * answered with a shake of the head, and `pass` says that it was. `tapped` is for a practice night: in a real one the player
   * would hold the storyteller's phone and tap, and nothing would be on the public screen.
   */
  | { kind: 'choose'; lead: string; count: number; blocked: string[]; picked?: string[]; optional?: true; pass?: true; tapped?: true }
  /** The player names a character, by pointing at it or tapping it. `who` is the player it is about. */
  | { kind: 'guess'; lead: string; roles: RoleId[]; who?: string; picked?: RoleId | null; optional?: true; pass?: true; tapped?: true }
  | { kind: 'grimoire' };
