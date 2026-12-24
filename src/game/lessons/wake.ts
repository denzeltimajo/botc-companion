import type { ShowCard } from '../cards';
import { execute } from '../day';
import { killSeat } from '../effects';
import { createGame, newSeat, settleSecrets, startNight } from '../game';
import { blankAnswer, cardsFor, choiceOf, fillAnswer, nightSteps, randomTargets, type Step } from '../night';
import { pick, seededRng, shuffle, type Rng } from '../random';
import { roleName } from '../roles';
import { players, seatById, seatName } from '../seating';
import { EVIL_INFO_FROM, MAX_PLAYERS, MIN_PLAYERS, generateBag } from '../setup';
import { ROLE_IDS, type Game, type RoleId } from '../types';
import type { Chair, Play, Slide, WakeScene } from './scene';

/**
 * Practice nights: what a player sees when the storyteller wakes them. A game is made up for it, with the people who are
 * really at the table, and played with the functions of a real night. So the questions, the cards and the answers are the
 * ones that will come up later.
 */

const ALL: ReadonlySet<RoleId> = new Set(ROLE_IDS);
const NAMES = ['Ana', 'Ben', 'Cleo', 'Dana', 'Eli', 'Farah', 'Gus'];

/** What the Drunk believes in, in a practice night. */
const BELIEF: RoleId = 'empath';

/** The people who are really here, or a made-up table as long as there are not enough of them for a game. */
export function practiceTable(chairs: readonly Chair[]): readonly Chair[] {
  const count = chairs.filter((c) => !c.empty).length;
  return count >= MIN_PLAYERS && count <= MAX_PLAYERS ? chairs : NAMES.map((name, i) => ({ id: `s${i}`, name, empty: false }));
}

/** One time the storyteller wakes this character. */
interface Wake {
  night: 1 | 2;
  step: 'minions' | 'demon' | 'become' | 'role';
}
const first = (...steps: Array<Wake['step']>): Wake[] => steps.map((step) => ({ night: 1, step }));
const later = (...steps: Array<Wake['step']>): Wake[] => steps.map((step) => ({ night: 2, step }));

const WAKES: Partial<Record<RoleId, Wake[]>> = {
  washerwoman: first('role'),
  librarian: first('role'),
  investigator: first('role'),
  chef: first('role'),
  empath: first('role'),
  fortuneteller: first('role'),
  undertaker: later('role'),
  monk: later('role'),
  ravenkeeper: later('role'),
  butler: first('role'),
  drunk: first('role'),
  poisoner: first('minions', 'role'),
  spy: first('minions', 'role'),
  scarletwoman: [...first('minions'), ...later('become')],
  baron: first('minions'),
  imp: [...first('demon'), ...later('role')],
};

/** Characters the storyteller wakes at some point, for any reason. */
export const wakesUp = (role: RoleId): boolean => role in WAKES;

/** Everybody gets a character at random, except whoever plays the one being practiced. */
function deal(role: RoleId, play: Play, chairs: readonly Chair[]): { game: Game; actor: string } {
  const rng = seededRng(play.seed);
  const game = createGame(chairs.map(({ id, name, empty }) => ({ ...newSeat(empty ? 'empty' : 'player', name), id })));
  const everyone = players(game);
  const actor = everyone.find((s) => s.id === play.actor) ?? everyone[0]!;
  // Everybody needs somebody to find: the Librarian an Outsider, which a Baron brings, and the others a Townsfolk, which the
  // Baron would take away from a small table. Nobody else holds what the Drunk believes in.
  const pool = new Set(ROLE_IDS.filter((id) => id !== 'drunk' && id !== 'baron' && (role !== 'drunk' || id !== BELIEF)));
  const chosen: RoleId[] = role === 'librarian' ? [role, 'baron'] : [role];
  const bag = shuffle(
    generateBag(everyone.length, pool, rng, { chosen, believable: ALL }).filter((id) => id !== role),
    rng,
  );
  for (const seat of everyone) seat.role = seat === actor ? role : bag.shift()!;
  if (role === 'drunk') actor.believes = BELIEF;
  // A small table can see how the evil team meets as well, even though the storyteller decides whether it will.
  game.tellEvil = true;
  settleSecrets(game, ALL, rng);
  for (const seat of everyone) seat.told = seat.believes ?? seat.role;
  return { game, actor: actor.id };
}

/** Whatever has to happen by day or in the dark for this character to be woken on the second night. */
function secondNight(role: RoleId, actor: string, night: Game, rng: Rng): Game {
  const game = structuredClone(night);
  game.stage = 'day';
  const others = players(game).filter((s) => s.id !== actor);
  // Nobody whose execution would end the game.
  if (role === 'undertaker') execute(game, pick(others.filter((s) => s.role !== 'imp' && s.role !== 'saint'), rng)!.id, 'vote');
  if (role === 'scarletwoman') execute(game, others.find((s) => s.role === 'imp')!.id, 'vote');
  startNight(game, ALL, rng);
  if (role === 'ravenkeeper') killSeat(game, actor);
  return game;
}

/** What the storyteller could say while a card is up. */
function wordsFor(role: RoleId, step: Step, card: ShowCard): string {
  if (step.type === 'minions') return card.kind === 'seats' && card.lead === 'This is the Demon' ? 'On the first night I wake all Minions together, and show them who the Demon is.' : 'And this is who the Minions are, so that they know each other.';
  if (step.type === 'demon')
    return card.kind === 'roles' ? 'Nobody has these three characters. The Demon can safely pretend to be one of them.' : 'On the first night I wake the Demon and show them who their Minions are.';
  if (step.type === 'become') return 'The Demon was executed, so the Scarlet Woman takes over. That night I wake them and show them this.';
  if (card.kind === 'choose')
    return {
      fortuneteller: 'Open your eyes and point at two players. You may even point at yourself. I tap them, and the screen marks them.',
      ravenkeeper: 'The Demon has killed you, so I wake you one last time. Point at any player.',
      monk: 'Open your eyes and point at the player you want to protect tonight. It cannot be yourself.',
      butler: 'Open your eyes and point at the player who will be your master tomorrow. It cannot be yourself.',
      poisoner: 'Open your eyes and point at the player you want to poison. Their ability stops working until tomorrow evening.',
      imp: 'From the second night on, open your eyes and point at the player you want to kill.',
    }[role as 'imp'];
  switch (role) {
    case 'washerwoman':
    case 'librarian':
    case 'investigator':
      return card.kind === 'seats' && card.role ? `Open your eyes. One of these two is the ${roleName(card.role)}, but you are not told which. Remember them, then close your eyes.` : 'A zero means that there are no Outsiders in this game.';
    case 'chef':
      return 'Open your eyes. This is how many pairs of evil players sit side by side. You see it once.';
    case 'empath':
      return 'Open your eyes. This is how many of the two living players next to you are evil. You get a new number every night.';
    case 'drunk':
      return 'The Drunk thinks they are somebody else, here the Empath. The screen looks the same for them, but what it shows may be wrong. Nobody ever tells them.';
    case 'fortuneteller':
      return 'Yes means that one of the two is the Demon. But one good player also gives a yes, and nobody knows who.';
    case 'undertaker':
      return card.kind === 'role' ? 'Open your eyes. This is the character of the player who was executed today.' : '';
    case 'ravenkeeper':
      return 'This is the character of the player you pointed at. You may tell everyone in the morning.';
    case 'spy':
      return 'Open your eyes. This is the Grimoire, and it shows who everybody is. Take your time. For this practice all characters are made up.';
    default:
      return '';
  }
}

/** Every screen of a practice night in order: asleep, awake, asleep again. */
export function wakeSlides(role: RoleId, play: Play, chairs: readonly Chair[]): Slide[] {
  const wakes = WAKES[role];
  if (!wakes) return [];
  const rng = seededRng(play.seed * 31 + play.round);
  const { game: table, actor } = deal(role, play, practiceTable(chairs));
  startNight(table, ALL, rng);
  const nights: Record<Wake['night'], Game> = { 1: table, 2: wakes.some((w) => w.night === 2) ? secondNight(role, actor, table, rng) : table };

  const small = players(table).length < EVIL_INFO_FROM;
  const turns = wakes.flatMap(({ night, step: type }) => {
    const game = nights[night];
    const step = nightSteps(game).find((s) => s.type === type && s.seats.includes(actor) && (type !== 'role' || s.seats[0] === actor));
    return step ? [{ game, step }] : [];
  });
  if (turns.length === 0) return [];

  const name = seatName(table, actor);
  const slides: Slide[] = [];
  const sleep = (game: Game, title: string, say: string, next: string) =>
    slides.push({ id: `wake-${slides.length}`, title, say, next, scene: { kind: 'wake', role, game, actor, card: null } });

  turns.forEach(({ game, step }, i) => {
    const before = turns[i - 1];
    sleep(game, 'Everyone is asleep', !before ? opening(role, game, actor) : before.game === game ? 'Close your eyes again. Later that night I wake you once more.' : 'Close your eyes again. Then comes the day, and after it the next night.', step.seats.length > 1 ? 'Wake the Minions' : `Wake ${name}`);
    const cards = cardsOf(game, step, play, rng);
    cards.forEach((card, c) => {
      const last = c === cards.length - 1;
      const asks = card.kind === 'choose';
      const tune = asks || step.type !== 'role' ? undefined : tuneOf(role, card);
      slides.push({
        id: `wake-${slides.length}`,
        title: asks ? `The screen asks ${name}` : `The screen shows ${name}`,
        say: `${wordsFor(role, step, card)}${small && (step.type === 'minions' || step.type === 'demon') && c === 0 ? ' With fewer than seven players that only happens if I decide so.' : ''}`,
        next: asks ? (last ? 'Back to sleep' : 'Show result') : last ? 'Back to sleep' : 'Next',
        scene: { kind: 'wake', role, game, actor, card, ...(tune ? { tune } : {}) },
        ...(asks ? { pick: { count: card.count as 1 | 2, blocked: card.blocked, hint: `Tap who ${name} points at` } } : {}),
      });
    });
  });
  sleep(turns[turns.length - 1]!.game, 'Everyone is asleep again', 'Close your eyes again. Everybody else had their eyes closed, so nobody has seen any of it.', 'Done');
  return slides;
}

function opening(role: RoleId, game: Game, actor: string): string {
  const name = seatName(game, actor);
  if (role === 'undertaker') return `Today ${seatName(game, game.day.execution?.seat)} was executed. Now it is night. Everyone, close your eyes.`;
  if (role === 'ravenkeeper') return `Everyone, close your eyes. Tonight the Demon kills ${name}, who is the Ravenkeeper.`;
  return 'It is night. Everyone, close your eyes. Nobody says a word.';
}

/** The cards of a real night, with the storyteller's own choices on them. */
function cardsOf(game: Game, step: Step, play: Play, rng: Rng): ShowCard[] {
  if (step.type !== 'role') return cardsFor(game, step, undefined);
  const choice = choiceOf(step);
  // As long as nobody has pointed, the answer behind the question is about somebody at random.
  const targets = !choice ? [] : play.picks.length >= choice.count ? play.picks.slice(0, choice.count) : randomTargets(game, step, rng);
  const answer = fillAnswer(game, step, { ...blankAnswer(), truthful: !step.impaired, registers: { recluse: false, spy: false }, targets }, ALL, rng);
  if (play.yes !== null && answer.yes !== null) answer.yes = play.yes;
  if (play.number !== null && answer.number !== null) answer.number = play.number;
  return cardsFor(game, step, answer).map((card) => (card.kind === 'choose' ? { ...card, picked: [...play.picks] } : card));
}

function tuneOf(role: RoleId, card: ShowCard): WakeScene['tune'] {
  if (card.kind === 'yesno') return { kind: 'yes', yes: card.yes };
  if (role === 'librarian') return { kind: 'other' };
  if (card.kind === 'number') return { kind: 'number', n: card.n, max: role === 'chef' ? 3 : 2 };
  return role === 'washerwoman' || role === 'investigator' || role === 'undertaker' ? { kind: 'other' } : undefined;
}

/** Everybody who can be tapped at the practice table. */
export const canPlay = (game: Game, id: string): boolean => seatById(game, id)?.kind === 'player';
