import type { RoleId } from './types';

/**
 * One thing to show a woken player, on the storyteller's phone or on the public screen.
 * Replaces pointing, finger numbers and thumbs up or down. Seats are referenced by id.
 */
export type ShowCard =
  | { kind: 'text'; lead: string; note?: string }
  | { kind: 'role'; lead: string; role: RoleId; note?: string }
  | { kind: 'roles'; lead: string; roles: RoleId[] }
  | { kind: 'seats'; lead: string; seats: string[]; role?: RoleId }
  | { kind: 'number'; n: number; note: string }
  | { kind: 'yesno'; yes: boolean; note: string; seats?: string[] }
  | { kind: 'choose'; lead: string; count: number; blocked: string[] }
  | { kind: 'grimoire' };
