import { createGame, newSeat } from '../game';
import { teamOf } from '../roles';
import { isAlive, seatById } from '../seating';
import type { Game, RoleId } from '../types';
import type { Link, Middle, Person, Scene, Sign, TableView } from './scene';

/** The made-up table of the animated slides. */

const NAMES = ['Ana', 'Ben', 'Cleo', 'Dana', 'Eli', 'Farah', 'Gus', 'Hana', 'Iris', 'Jude'];

/** Characters in seat order. A Drunk comes with the character they believe in. */
export type Cast = ReadonlyArray<RoleId | readonly ['drunk', RoleId]>;

export function seatPeople(cast: Cast): Game {
  const game = createGame(
    cast.map((entry, i) => {
      const [role, believes] = typeof entry === 'string' ? [entry, null] : entry;
      return { ...newSeat('player', NAMES[i]), id: `s${i}`, role, believes, told: believes ?? role };
    }),
  );
  game.cycle = 2;
  return game;
}

export const nameOf = (game: Game, id: string): string => seatById(game, id)!.name;
export const roleAt = (game: Game, id: string): RoleId => seatById(game, id)!.role!;
export const idsOf = (game: Game): string[] => game.seats.map((s) => s.id);
export const holderOf = (game: Game, role: RoleId): string => game.seats.find((s) => s.role === role)!.id;

export interface Look {
  sky: TableView['sky'];
  line?: TableView['line'];
  /** Whose eyes are open tonight. */
  awake?: readonly string[];
  /** Whose character everybody watching can see. */
  known?: 'all' | readonly string[];
  /** Faces other than their own, for someone who believes in or passes as another character. */
  as?: Readonly<Record<string, RoleId>>;
  /** Question marks in the color of their team. */
  teams?: true;
  lit?: readonly string[];
  weak?: readonly string[];
  badges?: Readonly<Record<string, Sign>>;
  up?: readonly string[];
  down?: readonly string[];
  talk?: readonly string[];
  links?: Link[];
  middle?: Middle;
}

/** The table as it stands, drawn for everybody to see. */
export function look(game: Game, view: Look): TableView {
  const { sky, known = 'all', as = {}, badges = {} } = view;
  const people = game.seats.map((seat): Person => {
    const has = (list?: readonly string[]) => list?.includes(seat.id) ?? false;
    const shown = known === 'all' || known.includes(seat.id);
    return {
      id: seat.id,
      name: seat.name,
      face: as[seat.id] ?? (shown ? seat.role : null),
      ...(view.teams && seat.role ? { team: teamOf(seat.role) } : {}),
      ...(sky === 'night' && view.awake ? { eyes: has(view.awake) ? 'open' : 'closed' } : {}),
      ...(isAlive(seat) ? {} : { dead: true }),
      ...(has(view.lit) ? { lit: true } : {}),
      ...(has(view.weak) ? { weak: true } : {}),
      ...(badges[seat.id] ? { badge: badges[seat.id] } : {}),
      ...(has(view.up) ? { hand: 'up' } : has(view.down) ? { hand: 'down' } : {}),
      ...(has(view.talk) ? { talks: true } : {}),
    };
  });
  return { sky, people, links: view.links ?? [], ...(view.line ? { line: view.line } : {}), ...(view.middle ? { middle: view.middle } : {}) };
}

export const still = (view: TableView): Scene => ({ kind: 'table', views: [view], ms: 0, loop: false });
export const steps = (views: TableView[], ms = 1500): Scene => ({ kind: 'table', views, ms, loop: false });
export const loop = (views: TableView[], ms = 2200): Scene => ({ kind: 'table', views, ms, loop: true });
/** A loop through several nights and days. */
export const darkLoop = (views: TableView[], ms: number): Scene => ({ kind: 'table', views, ms, loop: true, dark: true });
export const point = (from: string, ...to: string[]): Link[] => to.map((id) => ({ from, to: id, kind: 'point' }));
