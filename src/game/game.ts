import { checkWin, emptyDay, execute } from './day';
import { clearTokens, log, placeToken } from './effects';
import { autoAnswer, commitStep, nightSteps, type Step } from './night';
import { checkBag, dealOrder, generateBag, pickBelief, pickBluffs, pickHerring } from './setup';
import { actingRole, seatById, seatName, players } from './seating';
import { shuffle, uid, type Rng } from './random';
import type { Game, NightState, RoleId, Seat, Win } from './types';

export const MAX_SEATS = 20;

export const newSeat = (kind: Seat['kind'], name = ''): Seat => ({
  id: uid(),
  kind,
  name,
  role: null,
  believes: null,
  told: null,
  alive: true,
  shownDead: false,
  ghostVote: true,
  tokens: [],
});

const emptyNight = (): NightState => ({ step: 'dusk', done: [], answers: {}, deaths: [] });

export const createGame = (seats: Seat[] = []): Game => ({
  v: 1,
  id: uid(),
  stage: 'setup',
  cycle: 0,
  seats,
  bag: [],
  bluffs: [],
  night: emptyNight(),
  day: emptyDay(),
  pendingDemon: null,
  win: null,
  log: [],
});

/** Same people in the same chairs, everything else cleared. */
export const rematch = (game: Game): Game =>
  createGame(game.seats.map((s) => ({ ...newSeat(s.kind, s.name), id: s.id })));

// Seats -----------------------------------------------------------------------------------------

export function addSeat(game: Game, kind: Seat['kind'], name = ''): void {
  if (game.seats.length < MAX_SEATS) game.seats.push(newSeat(kind, name.trim()));
}

/** Accepts a pasted list: one name per line, or separated by commas. */
export function addNames(game: Game, text: string): number {
  const names = text
    .split(/[\n,;]+/)
    .map((n) => n.trim())
    .filter(Boolean)
    .slice(0, MAX_SEATS - game.seats.length);
  for (const name of names) addSeat(game, 'player', name);
  return names.length;
}

export function removeSeat(game: Game, id: string): void {
  game.seats = game.seats.filter((s) => s.id !== id);
}

export function moveSeat(game: Game, id: string, to: number): void {
  const from = game.seats.findIndex((s) => s.id === id);
  if (from < 0) return;
  const [seat] = game.seats.splice(from, 1);
  game.seats.splice(Math.max(0, Math.min(game.seats.length, to)), 0, seat!);
}

export function setSeatKind(game: Game, id: string, kind: Seat['kind']): void {
  const seat = seatById(game, id);
  if (!seat || seat.kind === kind) return;
  Object.assign(seat, { ...newSeat(kind, kind === 'empty' ? '' : seat.name), id });
}

export function shuffleSeats(game: Game, rng: Rng): void {
  game.seats = shuffle(game.seats, rng);
}

// Characters ------------------------------------------------------------------------------------

/**
 * Puts a random legal set in the bag, drawn only from `pool`. Characters in `keep` stay if they still fit.
 * A different bag takes back whatever was dealt from the old one.
 */
export function fillBag(game: Game, pool: ReadonlySet<RoleId>, enabled: ReadonlySet<RoleId>, rng: Rng, keep: readonly RoleId[] = []): void {
  const bag = generateBag(players(game).length, pool, rng, { keep, believable: enabled });
  if (bag.length === game.bag.length && bag.every((id) => game.bag.includes(id))) return;
  game.bag = bag;
  game.bluffs = [];
  for (const seat of players(game)) Object.assign(seat, { role: null, believes: null, told: null, tokens: [] });
}

/**
 * Brings the bag back in line after the table, or the characters that can be drawn, have changed.
 * Swaps out what no longer fits and leaves the rest alone. Does nothing when all is well.
 */
export function refreshBag(game: Game, pool: ReadonlySet<RoleId>, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const everyone = players(game);
  const dealt = everyone.some((s) => s.role !== null);
  // Someone is recording a real bag seat by seat. That is not ours to finish.
  if (dealt && game.bag.length !== everyone.length) return;
  const fits = game.bag.every((id) => pool.has(id));
  if (fits && (dealt || checkBag(everyone.length, game.bag, enabled).ok)) return;
  fillBag(game, pool, enabled, rng, game.bag);
}

/** Hands the bag out at random, then settles everything the storyteller has to decide before night one. */
export function dealBag(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const order = dealOrder(game.bag, rng);
  players(game).forEach((seat, i) => {
    seat.role = order[i] ?? null;
    seat.believes = null;
    seat.told = null;
    seat.tokens = [];
  });
  settleSecrets(game, enabled, rng);
}

/** Drunk's belief, red herring and Demon bluffs. Keeps choices that are still valid. */
export function settleSecrets(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng, force = false): void {
  const everyone = players(game);
  for (const seat of everyone) {
    if (seat.role !== 'drunk') seat.believes = null;
    else if (force || !seat.believes || everyone.some((s) => s.role === seat.believes))
      seat.believes = pickBelief(game, enabled, rng);
  }

  const hasTeller = everyone.some((s) => s.role === 'fortuneteller');
  const herring = everyone.find((s) => s.tokens.some((t) => t.kind === 'herring'));
  const herringValid = herring?.role != null && !['poisoner', 'spy', 'scarletwoman', 'baron', 'imp'].includes(herring.role);
  if (!hasTeller || force || !herringValid) {
    clearTokens(game, (t) => t.kind === 'herring');
    if (hasTeller) setHerring(game, pickHerring(game, rng));
  }

  const taken = new Set(everyone.flatMap((s) => [s.role, s.believes]));
  if (force || game.bluffs.length < 3 || game.bluffs.some((id) => taken.has(id))) game.bluffs = pickBluffs(game, enabled, rng);
}

export function setHerring(game: Game, seatId: string | null): void {
  clearTokens(game, (t) => t.kind === 'herring');
  if (seatId) placeToken(game, seatId, 'herring', 'fortuneteller');
}

/** Gives a player a character by hand. A character already held elsewhere trades places. */
export function assignRole(game: Game, seatId: string, role: RoleId | null, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const seat = seatById(game, seatId);
  if (!seat || seat.role === role) return;
  if (game.stage === 'setup' && role) {
    const holder = players(game).find((s) => s.role === role);
    if (holder) {
      holder.role = seat.role;
      if (holder.role !== 'drunk') holder.believes = null;
    }
  }
  seat.role = role;
  if (role !== 'drunk') seat.believes = null;
  if (game.stage === 'setup') {
    game.bag = players(game).flatMap((s) => (s.role ? [s.role] : []));
    settleSecrets(game, enabled, rng);
  } else if (role === 'drunk' && !seat.believes) {
    seat.believes = pickBelief(game, enabled, rng);
  }
}

// Phases ----------------------------------------------------------------------------------------

export function startNight(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  if (game.stage === 'setup') settleSecrets(game, enabled, rng);
  // Poison and the Butler's choice last until dusk.
  clearTokens(game, (t) => t.kind === 'poisoned' || t.kind === 'master' || t.kind === 'protected');
  game.stage = 'night';
  game.cycle += 1;
  game.night = emptyNight();
  if (game.cycle > 1) game.day.vote = null;
}

/** The step on screen. If it has vanished, because the storyteller changed or killed someone by hand, the next unfinished one. */
export const currentStep = (game: Game): Step => {
  const steps = nightSteps(game);
  return (
    steps.find((s) => s.key === game.night.step) ??
    steps.find((s) => s.type !== 'dusk' && !game.night.done.includes(s.key)) ??
    steps[steps.length - 1]!
  );
};

/** Makes sure the step on screen has its automatic answer ready. */
export function prepareStep(game: Game, step: Step, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  if (step.type === 'role' && !game.night.answers[step.key]) game.night.answers[step.key] = autoAnswer(game, step, enabled, rng);
}

export function goToStep(game: Game, key: string, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const step = nightSteps(game).find((s) => s.key === key);
  if (!step) return;
  game.night.step = key;
  prepareStep(game, step, enabled, rng);
}

/** Finishes the step on screen and moves to the next one that still needs doing. */
export function finishStep(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const step = currentStep(game);
  commitStep(game, step);
  const steps = nightSteps(game);
  const at = steps.findIndex((s) => s.key === step.key);
  const next = steps.slice(at + 1).find((s) => !game.night.done.includes(s.key)) ?? steps[steps.length - 1]!;
  goToStep(game, next.key, enabled, rng);
}

/** Everyone who is left knows their character already, for example from a real bag. Goes on with the rest of the night. */
export function skipCharacters(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const at = currentStep(game);
  for (const step of nightSteps(game)) if (step.type === 'character') commitStep(game, step);
  // Skipped before anybody has closed their eyes: that still has to happen first.
  if (at.type !== 'character') return;
  const steps = nightSteps(game);
  const next = steps.find((s) => s.type !== 'dusk' && !game.night.done.includes(s.key)) ?? steps[steps.length - 1]!;
  goToStep(game, next.key, enabled, rng);
}

/** Notes that this player has now seen the character they have, or believe they have. */
export function markTold(game: Game, seatId: string): void {
  const seat = seatById(game, seatId);
  if (seat) seat.told = actingRole(seat);
}

/** A phone reports which character it put on screen. Ignored if the player has been given another one since. */
export function commitTold(game: Game, seatId: string, role: RoleId): void {
  const seat = seatById(game, seatId);
  if (seat && actingRole(seat) === role) seat.told = role;
}

export function previousStep(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const steps = nightSteps(game);
  const at = steps.findIndex((s) => s.key === game.night.step);
  const previous = steps[at - 1];
  if (previous) goToStep(game, previous.key, enabled, rng);
}

/** Dawn. The town is awake, but does not know who died until `announceDeaths`. */
export function startDay(game: Game): void {
  clearTokens(game, (t) => t.kind === 'protected' || t.kind === 'executed');
  game.stage = 'day';
  game.day = emptyDay();
  const deaths = game.night.deaths;
  log(game, deaths.length === 0 ? 'Nobody died in the night.' : `Died in the night: ${deaths.map((id) => seatName(game, id)).join(', ')}.`);
}

export function announceDeaths(game: Game): void {
  for (const seat of game.seats) seat.shownDead = !seat.alive;
  game.day.morning = 'news';
}

export function openDay(game: Game): void {
  announceDeaths(game);
  game.day.morning = 'open';
}

/** Closes the day's executions with today's result, or with nobody. */
export function closeDay(game: Game, seatId: string | null): void {
  if (!game.day.execution) execute(game, seatId, seatId ? 'vote' : 'none');
  game.win = checkWin(game, { dayOver: true });
}

export function endGame(game: Game, win: Win): void {
  game.win = win;
  game.stage = 'over';
  for (const seat of game.seats) seat.shownDead = !seat.alive;
  log(game, `${win.team === 'good' ? 'Good' : 'Evil'} wins. ${win.reason}`);
}
