import { createGame, newSeat } from '../game';
import { isAlive, seatById } from '../seating';
import type { Game, RoleId } from '../types';
import type { Link, Middle, Person, Scene, Sign, TableView } from './scene';

/** The made-up tables of the slides. */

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
  /** Whose eyes are open tonight. */
  awake?: readonly string[];
  /** Whose character everybody watching can see. */
  known?: 'all' | readonly string[];
  /** Faces other than their own. */
  as?: Readonly<Record<string, RoleId>>;
  /** A second, smaller face for somebody who looks like, thinks they are or can act as another character. */
  also?: Readonly<Record<string, RoleId>>;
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
  const { sky, known = 'all', as = {}, also = {}, badges = {} } = view;
  const people = game.seats.map((seat): Person => {
    const has = (list?: readonly string[]) => list?.includes(seat.id) ?? false;
    const shown = known === 'all' || known.includes(seat.id);
    return {
      id: seat.id,
      name: seat.name,
      face: as[seat.id] ?? (shown ? seat.role : null),
      ...(also[seat.id] ? { also: also[seat.id] } : {}),
      ...(sky === 'night' && view.awake ? { eyes: has(view.awake) ? 'open' : 'closed' } : {}),
      ...(isAlive(seat) ? {} : { dead: true }),
      ...(has(view.lit) ? { lit: true } : {}),
      ...(has(view.weak) ? { weak: true } : {}),
      ...(badges[seat.id] ? { badge: badges[seat.id] } : {}),
      ...(has(view.up) ? { hand: 'up' } : has(view.down) ? { hand: 'down' } : {}),
      ...(has(view.talk) ? { talks: true } : {}),
    };
  });
  return { sky, people, links: view.links ?? [], ...(view.middle ? { middle: view.middle } : {}) };
}

interface Village extends Pick<Look, 'sky' | 'awake' | 'lit' | 'badges' | 'up' | 'talk' | 'links' | 'middle'> {
  dead?: readonly string[];
}

/** Eight villagers, two of whom are wolves: any game of this kind, without the characters of ours. */
export const WOLVES = ['s2', 's6'];
export function village({ sky, awake, dead, lit, badges = {}, up, talk, links = [], middle }: Village): TableView {
  const people = NAMES.slice(0, 8).map((name, i): Person => {
    const id = `s${i}`;
    const wolf = WOLVES.includes(id);
    return {
      id,
      name,
      face: null,
      figure: wolf ? 'wolf' : 'person',
      team: wolf ? 'demon' : 'townsfolk',
      ...(awake ? { eyes: awake.includes(id) ? 'open' : 'closed' } : {}),
      ...(dead?.includes(id) ? { dead: true } : {}),
      ...(lit?.includes(id) ? { lit: true } : {}),
      ...(badges[id] ? { badge: badges[id] } : {}),
      ...(up?.includes(id) ? { hand: 'up' } : {}),
      ...(talk?.includes(id) ? { talks: true } : {}),
    };
  });
  return { sky, people, links, ...(middle ? { middle } : {}) };
}

export const still = (view: TableView): Scene => ({ kind: 'table', view });
export const point = (from: string, ...to: string[]): Link[] => to.map((id) => ({ from, to: id, kind: 'point' }));
