import { createGame, newSeat } from '../game';
import { blankAnswer, cardsFor, choiceOf, fillAnswer, nightSteps, type Step } from '../night';
import { seededRng, shuffle } from '../random';
import { isEvilTeam, teamOf } from '../roles';
import { seatById } from '../seating';
import { ROLE_IDS, type Answer, type Game, type RoleId } from '../types';
import type { ShowCard } from '../cards';
import type { Link, Middle, Person, Pick, Play, Scene, Sign, TableView } from './scene';

/** Tutorials play at a made-up table, but by the real rules: whatever is chosen there, the app works out the answer. */

const NAMES = ['Ana', 'Ben', 'Cleo', 'Dana', 'Eli', 'Farah', 'Gus', 'Hana', 'Iris', 'Jude'];
const ALL: ReadonlySet<RoleId> = new Set(ROLE_IDS);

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

/** For a second example everybody but the first player changes seats. The first example is as written. */
export const arrange = (cast: Cast, seed: number): Cast => (seed <= 1 ? cast : [cast[0]!, ...shuffle(cast.slice(1), seededRng(seed))]);

export interface Turn {
  game: Game;
  step: Step;
  self: string;
}

/** The moment this character wakes up. */
export function nightTurn(game: Game, role: RoleId, cycle: 1 | 2): Turn {
  game.stage = 'night';
  game.cycle = cycle;
  const step = nightSteps(game).find((s) => s.type === 'role' && s.role === role);
  if (!step) throw new Error(`${role} does not wake up here`);
  return { game, step, self: step.seats[0]! };
}

export const answerTo = ({ game, step }: Turn, targets: string[], seed: number, registers: Partial<Answer['registers']> = {}): Answer =>
  fillAnswer(game, step, { ...blankAnswer(), truthful: !step.impaired, registers: { recluse: false, spy: false, ...registers }, targets }, ALL, seededRng(seed));

/** What the woken player is told, as opposed to what they are asked. */
export const toldCard = (turn: Turn, answer: Answer): ShowCard => cardsFor(turn.game, turn.step, answer).find((c) => c.kind !== 'choose')!;

/** The question, with whoever has been chosen so far. */
export function askCard(turn: Turn, picked: string[]): ShowCard {
  const card = cardsFor(turn.game, turn.step, undefined).find((c) => c.kind === 'choose');
  if (card?.kind !== 'choose') throw new Error('nothing to choose');
  return { ...card, picked };
}

/** Who was chosen. Until somebody has been, it is the example, so that every slide has something to show. */
export const chosen = (play: Play, example: string[]): string[] => (play.picks.length >= example.length ? play.picks.slice(0, example.length) : example);

export const pickFor = (turn: Turn, hint: string, example: string[]): Pick => {
  const choice = choiceOf(turn.step)!;
  return { count: choice.count, blocked: choice.notSelf ? [turn.self] : [], hint, example };
};

export const nameOf = (game: Game, id: string): string => seatById(game, id)!.name;
export const roleAt = (game: Game, id: string): RoleId => seatById(game, id)!.role!;
export const isEvilSeat = (game: Game, id: string): boolean => isEvilTeam(teamOf(roleAt(game, id)));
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
  card?: TableView['card'];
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
      ...(seat.alive ? {} : { dead: true }),
      ...(has(view.lit) ? { lit: true } : {}),
      ...(has(view.weak) ? { weak: true } : {}),
      ...(badges[seat.id] ? { badge: badges[seat.id] } : {}),
      ...(has(view.up) ? { hand: 'up' } : has(view.down) ? { hand: 'down' } : {}),
      ...(has(view.talk) ? { talks: true } : {}),
    };
  });
  return { sky, people, links: view.links ?? [], ...(view.line ? { line: view.line } : {}), ...(view.middle ? { middle: view.middle } : {}), ...(view.card ? { card: view.card } : {}) };
}

export const still = (view: TableView): Scene => ({ kind: 'table', views: [view], ms: 0, loop: false });
export const steps = (views: TableView[], ms = 1500): Scene => ({ kind: 'table', views, ms, loop: false });
export const loop = (views: TableView[], ms = 2200): Scene => ({ kind: 'table', views, ms, loop: true });
/** A loop through several nights and days. */
export const darkLoop = (views: TableView[], ms: number): Scene => ({ kind: 'table', views, ms, loop: true, dark: true });
export const point = (from: string, ...to: string[]): Link[] => to.map((id) => ({ from, to: id, kind: 'point' }));
