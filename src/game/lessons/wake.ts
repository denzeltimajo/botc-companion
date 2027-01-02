import type { ShowCard } from '../cards';
import { execute } from '../day';
import { killSeat, strike } from '../effects';
import { createGame, newSeat, seatMarionette, settleSecrets, startNight } from '../game';
import { blankAnswer, cardsFor, choiceOf, commitStep, fillAnswer, namesCharacter, nightSteps, randomTargets, type Step } from '../night';
import { OFFICIAL } from '../presets';
import { pick, seededRng, shuffle, type Rng } from '../random';
import { editionOf, isDemon, isWhole, roleName } from '../roles';
import { deadPlayers, farthest } from '../readings';
import { isDupe, players, seatById, seatName } from '../seating';
import { EVIL_INFO_FROM, MAX_PLAYERS, MIN_PLAYERS, generateBag } from '../setup';
import { TB_IDS, type Game, type RoleId } from '../types';
import type { Chair, Play, Slide, WakeScene } from './scene';

/**
 * Practice nights: what a player sees when the storyteller wakes them. A game is made up for it, with the people who are
 * really at the table, and played with the functions of a real night. So the questions, the cards and the answers are the
 * ones that will come up later.
 */

/**
 * A character is practiced among those that everybody at the table will see again: the script in use, if it is one that comes
 * with the app and has enough of them for a table of this size. Otherwise among those it was published with, or the best known.
 */
function company(role: RoleId, count: number, listed: readonly RoleId[] = []): ReadonlySet<RoleId> {
  const script = OFFICIAL.find(({ roles }) => roles.includes(role) && listed.length > 0 && listed.every((id) => roles.includes(id)) && count + SPARE <= roles.length);
  if (script) return new Set(script.roles);
  const { id, roles } = editionOf(role);
  return new Set(isWhole(id) ? roles : [...TB_IDS, role]);
}
/** Characters that nobody has, so that there is something to choose from. */
const SPARE = 3;
const NAMES = ['Ana', 'Ben', 'Cleo', 'Dana', 'Eli', 'Farah', 'Gus'];

/** What the Drunk and the Marionette believe in, in a practice night. */
const BELIEF: RoleId = 'empath';

/** The people who are really here, or a made-up table as long as there are not enough of them for a game. */
export function practiceTable(chairs: readonly Chair[]): readonly Chair[] {
  const count = chairs.filter((c) => !c.empty).length;
  return count >= MIN_PLAYERS && count <= MAX_PLAYERS ? chairs : NAMES.map((name, i) => ({ id: `s${i}`, name, empty: false }));
}

/** One time the storyteller wakes this character. */
interface Wake {
  night: 1 | 2;
  step: 'gift' | 'minions' | 'demon' | 'fooled' | 'become' | 'turned' | 'role';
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

  grandmother: first('role'),
  sailor: first('role'),
  chambermaid: first('role'),
  exorcist: later('role'),
  innkeeper: later('role'),
  gambler: later('role'),
  courtier: first('role'),
  professor: later('role'),
  goon: later('turned'),
  lunatic: [...first('fooled'), ...later('role')],
  godfather: [...first('minions', 'role'), ...later('role')],
  devilsadvocate: first('minions', 'role'),
  assassin: [...first('minions'), ...later('role')],
  mastermind: first('minions'),
  zombuul: [...first('demon'), ...later('role')],
  pukka: first('demon', 'role'),
  shabaloth: [...first('demon'), ...later('role')],
  po: [...first('demon'), ...later('role')],

  ogre: first('role'),
  boffin: first('gift', 'minions'),
  marionette: first('role'),

  clockmaker: first('role'),
  sage: later('role'),
  dreamer: first('role'),
  oracle: later('role'),
  philosopher: first('role'),
};

/** Characters the storyteller wakes at some point, for any reason. */
export const wakesUp = (role: RoleId): boolean => role in WAKES;

/** Who has to be there as well, so that there is something to see. A Baron brings the Librarian an Outsider. */
const WITH: Partial<Record<RoleId, RoleId[]>> = { librarian: ['baron'], godfather: ['moonchild'], professor: ['chambermaid'] };

/** Everybody gets a character at random, except whoever plays the one being practiced. */
function deal(role: RoleId, play: Play, chairs: readonly Chair[], all: ReadonlySet<RoleId>): { game: Game; actor: string } {
  const rng = seededRng(play.seed);
  const game = createGame(chairs.map(({ id, name, empty }) => ({ ...newSeat(empty ? 'empty' : 'player', name), id })));
  const everyone = players(game);
  const actor = everyone.find((s) => s.id === play.actor) ?? everyone[0]!;
  // Everybody needs somebody to find: the Librarian an Outsider, which a Baron brings, and the others a Townsfolk, which the
  // Baron would take away from a small table. Nobody else holds what the Drunk believes in.
  const deceived = role === 'drunk' || role === 'marionette';
  const pool = new Set([...all].filter((id) => id !== 'drunk' && id !== 'baron' && (!deceived || id !== BELIEF)));
  const chosen: RoleId[] = [role, ...(WITH[role] ?? [])];
  const bag = shuffle(
    generateBag(everyone.length, pool, rng, { chosen, believable: all }).filter((id) => id !== role),
    rng,
  );
  for (const seat of everyone) seat.role = seat === actor ? role : bag.shift()!;
  if (isDupe(actor)) actor.believes = BELIEF;
  // Whoever plays the Marionette stays where they are, so the Demon moves next to them.
  actor.given = true;
  seatMarionette(game, rng);
  // A small table can see how the evil team meets as well, even though the storyteller decides whether it will.
  game.tellEvil = true;
  settleSecrets(game, all, rng);
  for (const seat of everyone) seat.told = seat.believes ?? seat.role;
  return { game, actor: actor.id };
}

/** Whatever has to happen by day or in the dark for this character to be woken on the second night. */
function secondNight(role: RoleId, actor: string, night: Game, all: ReadonlySet<RoleId>, rng: Rng): Game {
  const game = structuredClone(night);
  game.stage = 'day';
  const others = players(game).filter((s) => s.id !== actor);
  const holder = (id: RoleId) => others.find((s) => s.role === id)!.id;
  // Nobody whose execution would end the game.
  if (role === 'undertaker') execute(game, pick(others.filter((s) => s.role !== 'imp' && s.role !== 'saint'), rng)!.id, 'vote');
  if (role === 'scarletwoman') execute(game, holder('imp'), 'vote');
  if (role === 'godfather') execute(game, holder('moonchild'), 'vote', false);
  if (role === 'professor') execute(game, holder('chambermaid'), 'vote', false);
  // Somebody the town has executed, and somebody the Demon kills. What they were decides what there is to see.
  if (role === 'oracle') execute(game, pick(others.filter((s) => !isDemon(s.role) && s.role !== 'saint'), rng)!.id, 'vote', false);
  startNight(game, all, rng);
  if (role === 'oracle') killSeat(game, pick(others.filter((s) => s.alive && !isDemon(s.role)), rng)!.id);
  if (role === 'ravenkeeper') killSeat(game, actor);
  if (role === 'sage') strike(game, actor, 'demon');
  if (role === 'goon') {
    // The Demon is the first to choose them, or whoever wakes before.
    const demon = nightSteps(game).find((s) => s.type === 'role' && isDemon(s.role));
    if (demon) {
      game.night.answers[demon.key] = { ...blankAnswer(), targets: [actor] };
      commitStep(game, demon);
    }
  }
  return game;
}

/** What the storyteller could say while a card is up. */
function wordsFor(role: RoleId, step: Step, card: ShowCard, tapping: boolean): string {
  if (step.type === 'minions') return card.kind === 'seats' && card.lead === 'This is the Demon' ? 'On the first night I wake all Minions together, and show them who the Demon is.' : 'And this is who the Minions are, so that they know each other.';
  if (step.type === 'demon')
    return card.kind === 'roles' ? 'Nobody has these three characters. The Demon can safely pretend to be one of them.' : 'On the first night I wake the Demon and show them who their Minions are.';
  if (step.type === 'become') return 'The Demon was executed, so the Scarlet Woman takes over. That night I wake them and show them this.';
  if (step.type === 'gift') return 'I wake the Boffin and the Demon together, and show both of them this. From now on the Demon can do what that character does as well.';
  if (step.type === 'fooled')
    return card.kind === 'roles' ? 'And three characters they could pretend to be. A Lunatic sees exactly what a Demon sees.' : 'The Lunatic thinks they are the Demon, so I wake them like one. These players are not really their Minions.';
  if (step.type === 'turned') return 'Tonight the Demon was the first to choose the Goon. The Goon survives, but is evil now, so I wake them and show them this.';
  if (card.kind === 'choose')
    return {
      fortuneteller: 'Open your eyes and point at two players. You may even point at yourself. I tap them, and the screen marks them.',
      ravenkeeper: 'The Demon has killed you, so I wake you one last time. Point at any player.',
      monk: 'Open your eyes and point at the player you want to protect tonight. It cannot be yourself.',
      butler: 'Open your eyes and point at the player who will be your master tomorrow. It cannot be yourself.',
      poisoner: 'Open your eyes and point at the player you want to poison. Their ability stops working until tomorrow evening.',
      imp: 'From the second night on, open your eyes and point at the player you want to kill.',

      sailor: 'Open your eyes and point at a living player. One of you two will be drunk until tomorrow evening, and I decide who.',
      chambermaid: 'Open your eyes and point at two living players. I tap them, and then show you how many of them were awake tonight.',
      exorcist: 'Open your eyes and point at a player. If it is the Demon, they do nothing tonight. Tomorrow you have to choose somebody else.',
      innkeeper: 'Open your eyes and point at two players. Neither can die tonight, but one of them will be drunk.',
      gambler: `Open your eyes and point at a player. After that ${tapping ? 'I show you my phone, and you tap' : 'you point at'} the character you think they are.`,
      professor: 'Open your eyes and point at somebody who is dead, or shake your head if you would rather wait. You can do this once.',
      lunatic: 'Every night the Lunatic is asked whom they want to kill. The real Demon is shown whom they chose, and nothing else happens.',
      godfather: 'Today an Outsider was executed. That is why I wake the Godfather, who points at a player to kill.',
      devilsadvocate: 'Open your eyes and point at the player who will survive if they are executed tomorrow.',
      assassin: 'Open your eyes and point at the player you want to kill, or shake your head to wait. You can do this once, and nothing protects them.',
      zombuul: 'Nobody died today, so I wake the Zombuul. Open your eyes and point at the player you want to kill.',
      pukka: 'Open your eyes and point at a player. They are poisoned from now on, and tomorrow night they die.',
      shabaloth: 'From the second night on, open your eyes and point at two players you want to kill.',
      po: 'Open your eyes and point at a player you want to kill. Or shake your head, and tomorrow you choose three.',

      dreamer: 'Open your eyes and point at another player. I show you two characters, and one of them is who they are.',

      ogre: 'Open your eyes and point at another player. From now on you are on their side, and I will not tell you which one that is.',
    }[role as 'imp'];
  if (card.kind === 'guess' && role === 'philosopher')
    return `Open your eyes${tapping ? '. I show you my phone, and you tap a good character, or “Not tonight” to wait' : ' and point at a good character, or shake your head to wait'}. From then on you have its ability, and whoever is that character is drunk.`;
  if (card.kind === 'guess' && tapping)
    return role === 'courtier'
      ? 'Open your eyes. I show you my phone, and you tap a character, or “Not tonight” to wait. Whoever has it will be drunk for three nights and days.'
      : 'Now tap the character you think they are. If you are wrong, you die tonight. I will not tell you.';
  if (card.kind === 'guess')
    return role === 'courtier'
      ? 'Open your eyes and point at a character, or shake your head to wait. Whoever has it will be drunk for three nights and days.'
      : 'Now point at the character you think they are. If you are wrong, you die tonight. I will not tell you.';
  switch (role) {
    case 'washerwoman':
    case 'librarian':
    case 'investigator':
      return card.kind === 'seats' && card.role ? `Open your eyes. One of these two is the ${roleName(card.role)}, but you are not told which. Remember them, then close your eyes.` : 'A zero means that there are no Outsiders in this game.';
    case 'chef':
      return 'Open your eyes. This is how many pairs of evil players sit side by side. You see it once.';
    case 'empath':
      return 'Open your eyes. This is how many of the two living players next to you are evil. You get a new number every night.';
    case 'marionette':
      return 'The Marionette thinks they are somebody else, here the Empath. The screen looks the same for them, but what it shows may be wrong. Only the Demon knows.';
    case 'drunk':
      return 'The Drunk thinks they are somebody else, here the Empath. The screen looks the same for them, but what it shows may be wrong. Nobody ever tells them.';
    case 'fortuneteller':
      return 'Yes means that one of the two is the Demon. But one good player also gives a yes, and nobody knows who.';
    case 'undertaker':
      return card.kind === 'role' ? 'Open your eyes. This is the character of the player who was executed today.' : '';
    case 'ravenkeeper':
      return 'This is the character of the player you pointed at. You may tell everyone in the morning.';
    case 'clockmaker':
      return 'Open your eyes. This is how many steps it is from the Demon to the nearest Minion, the shorter way round. You see it once.';
    case 'sage':
      return 'The Demon has killed you, so I wake you one last time. One of these two is the Demon. In the morning you can tell everybody.';
    case 'dreamer':
      return 'One of these two characters is the player you pointed at. I do not say which. Remember both, and then close your eyes.';
    case 'oracle':
      return 'Open your eyes. This is how many of the dead players are evil. You get a new number every night.';
    case 'grandmother':
      return 'Open your eyes. This player is your grandchild, and this is who they are. If the Demon kills them, you die as well.';
    case 'chambermaid':
      return 'This is how many of the two were woken tonight because of their own character. You are not told which.';
    case 'godfather':
      return 'Open your eyes. These are the Outsiders in this game. You are not told who has them.';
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
  const people = practiceTable(chairs);
  const all = company(role, people.filter((c) => !c.empty).length, play.listed);
  const { game: table, actor } = deal(role, play, people, all);
  startNight(table, all, rng);
  const nights: Record<Wake['night'], Game> = { 1: table, 2: wakes.some((w) => w.night === 2) ? secondNight(role, actor, table, all, rng) : table };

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
    const tapping = namesCharacter(step) && !play.pointing;
    const cards = cardsOf(game, step, play, all, rng).map((card) => (tapping && card.kind === 'guess' ? { ...card, tapped: true as const } : card));
    cards.forEach((card, c) => {
      const last = c === cards.length - 1;
      const asks = card.kind === 'choose' || card.kind === 'guess';
      const tune = asks || step.type !== 'role' ? undefined : tuneOf(game, role, card);
      slides.push({
        id: `wake-${slides.length}`,
        title: `The ${tapping && card.kind === 'guess' ? 'phone' : 'screen'} ${asks ? 'asks' : 'shows'} ${name}`,
        say: `${wordsFor(role, step, card, tapping)}${small && (step.type === 'minions' || step.type === 'demon' || step.type === 'fooled') && c === 0 ? ' With fewer than seven players that only happens if I decide so.' : ''}`,
        next: last ? 'Back to sleep' : !asks || cards[c + 1]!.kind === 'guess' ? 'Next' : 'Show result',
        scene: { kind: 'wake', role, game, actor, card, ...(tune ? { tune } : {}) },
        ...(card.kind === 'choose' ? { pick: { count: card.count as 1 | 2 | 3, blocked: card.blocked, hint: `Tap who ${name} points at`, ...(card.optional ? { optional: true as const } : {}) } } : {}),
        ...(card.kind === 'guess' ? { pick: { count: 1 as const, blocked: [], hint: `Tap the character ${name} ${tapping ? 'chooses' : 'points at'}`, roles: card.roles, ...(card.optional ? { optional: true as const } : {}) } } : {}),
      });
    });
  });
  sleep(turns[turns.length - 1]!.game, 'Everyone is asleep again', 'Close your eyes again. Everybody else had their eyes closed, so nobody has seen any of it.', 'Done');
  return slides;
}

function opening(role: RoleId, game: Game, actor: string): string {
  const name = seatName(game, actor);
  if (role === 'undertaker') return `Today ${seatName(game, game.day.execution?.seat)} was executed. Now it is night. Everyone, close your eyes.`;
  if (role === 'ravenkeeper' || role === 'sage') return `Everyone, close your eyes. Tonight the Demon kills ${name}, who is the ${roleName(role)}.`;
  if (role === 'professor') return `Today ${seatName(game, game.day.execution?.seat)} was executed. Now it is night. Everyone, close your eyes.`;
  if (role === 'oracle') {
    const executed = game.day.execution?.seat;
    return `Today ${seatName(game, executed)} was executed, and now the Demon kills ${seatName(game, deadPlayers(game).find((s) => s.id !== executed)?.id)}. Everyone, close your eyes.`;
  }
  if (role === 'goon') return `Everyone, close your eyes. Tonight the Demon is the first to choose ${name}, who is the Goon.`;
  return 'It is night. Everyone, close your eyes. Nobody says a word.';
}

/** The cards of a real night, with the storyteller's own choices on them. */
function cardsOf(game: Game, step: Step, play: Play, all: ReadonlySet<RoleId>, rng: Rng): ShowCard[] {
  if (step.type !== 'role') return cardsFor(game, step, undefined);
  const choice = choiceOf(game, step);
  // As long as nobody has pointed, the answer behind the question is about somebody at random.
  const targets = !choice || choice.count === 0 ? [] : play.pass ? [] : play.picks.length >= choice.count ? play.picks.slice(0, choice.count) : randomTargets(game, step, rng);
  const answer = fillAnswer(game, step, { ...blankAnswer(), truthful: !step.impaired, registers: { recluse: false, spy: false }, targets }, all, rng);
  if (choice?.guess) answer.role = play.guess;
  if (play.yes !== null && answer.yes !== null) answer.yes = play.yes;
  if (play.number !== null && answer.number !== null) answer.number = play.number;
  const passed = play.pass ? { pass: true as const } : {};
  return cardsFor(game, step, answer, all).map((card) =>
    card.kind === 'choose' ? { ...card, picked: [...play.picks], ...passed } : card.kind === 'guess' ? { ...card, picked: play.guess, ...(targets[0] ? { who: targets[0] } : {}), ...passed } : card,
  );
}

function tuneOf(game: Game, role: RoleId, card: ShowCard): WakeScene['tune'] {
  if (card.kind === 'yesno') return { kind: 'yes', yes: card.yes };
  if (role === 'librarian') return { kind: 'other' };
  if (role === 'godfather') return undefined;
  if (card.kind === 'number') return { kind: 'number', n: card.n, min: role === 'clockmaker' ? 1 : 0, max: role === 'clockmaker' ? farthest(game) : role === 'oracle' ? deadPlayers(game).length : role === 'chef' ? 3 : 2 };
  return role === 'washerwoman' || role === 'investigator' || role === 'sage' || role === 'undertaker' || role === 'grandmother' || role === 'dreamer' ? { kind: 'other' } : undefined;
}

/** Everybody who can be tapped at the practice table. */
export const canPlay = (game: Game, id: string): boolean => seatById(game, id)?.kind === 'player';
