import { checkWin, emptyDay, execute } from './day';
import { clearTokens, feign, gain, killSeat, log, loseGain, placeToken, settleMuddle, wouldFeign } from './effects';
import { skipNote } from './coach';
import { settleHints } from './hints';
import { autoAnswer, commitStep, nightSteps, stepName, type Step } from './night';
import { pickDelusion, settleGift, settlePlans } from './plans';
import { ROLES, isDemon } from './roles';
import { BLUFF_COUNT, beliefPool, dealOrder, generateBag, pickBelief, pickBluffs, pickHerring } from './setup';
import { gainOf, actingRole, inSeatOrder, isAlive, isDupe, isGood, isMistaken, seatById, seatName, players } from './seating';
import { pick, shuffle, uid, type Rng } from './random';
import type { Execution, Game, NightState, RoleId, Seat, Token, Win } from './types';

export const MAX_SEATS = 20;

export const newSeat = (kind: Seat['kind'], name = ''): Seat => ({
  id: uid(),
  kind,
  name,
  role: null,
  believes: null,
  told: null,
  given: false,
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
  picked: [],
  mayLook: false,
  bluffs: [],
  tellEvil: false,
  night: emptyNight(),
  day: emptyDay(),
  pendingDemon: null,
  win: null,
  log: [],
});

/** Same people in the same chairs, everything else cleared. */
export const rematch = (game: Game): Game => ({
  ...createGame(game.seats.map((s) => ({ ...newSeat(s.kind, s.name), id: s.id }))),
  tellEvil: game.tellEvil,
});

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
  tidyBag(game);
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
  tidyBag(game);
}

/** Players trade places. A gap is a spot at the real table where nobody can sit, so every one of them stays exactly where it is. */
export function shuffleSeats(game: Game, rng: Rng): void {
  const order = shuffle(players(game), rng);
  game.seats = game.seats.map((seat) => (seat.kind === 'empty' ? seat : order.shift()!));
}

// Characters ------------------------------------------------------------------------------------

function takeBack(seat: Seat): void {
  Object.assign(seat, { role: null, believes: null, told: null, given: false, tokens: [] });
  delete seat.turned;
}

/** Once everyone has a character, those are the game. Anything left over goes back in the box. */
function tidyBag(game: Game): void {
  const everyone = players(game);
  if (game.stage !== 'setup' || everyone.length === 0 || everyone.some((s) => s.role === null)) return;
  game.bag = everyone.map((s) => s.role!);
  game.picked = game.picked.filter((id) => game.bag.includes(id));
}

/** What a new draw may not replace: characters picked by hand, and the ones given to a player by hand. */
export const handPicked = (game: Game): RoleId[] => [...new Set([...game.picked, ...players(game).flatMap((s) => (s.given && s.role ? [s.role] : []))])];

/** Everyone hands their character back. What is in the bag stays the same. */
export function takeAllBack(game: Game): void {
  game.mayLook = false;
  for (const seat of players(game)) takeBack(seat);
}

/** The Demon, if the list has only one. Then it is always in the game, because there is no game without a Demon. */
export const onlyDemon = (listed: ReadonlySet<RoleId>): RoleId | null => {
  const demons = [...listed].filter(isDemon);
  return demons.length === 1 ? demons[0]! : null;
};

/** Puts a character in the game, or takes it out again. Players who hold something else are not touched. */
export function toggleInBag(game: Game, role: RoleId, listed: ReadonlySet<RoleId>): void {
  const always = onlyDemon(listed);
  if (always && !game.bag.some(isDemon)) game.bag.push(always);
  if (role === always && game.bag.includes(role)) return;
  if (game.bag.includes(role)) return takeOut(game, [role]);
  // Normally there is one Demon, so another one takes its place.
  if (isDemon(role)) takeOut(game, game.bag.filter(isDemon));
  game.bag.push(role);
  game.picked.push(role);
}

/** Whoever held one of these has nothing now. */
export function takeOut(game: Game, roles: readonly RoleId[]): void {
  game.bag = game.bag.filter((id) => !roles.includes(id));
  game.picked = game.picked.filter((id) => !roles.includes(id));
  for (const seat of players(game)) if (seat.role && roles.includes(seat.role)) takeBack(seat);
}

/** Empties the bag, except for a Demon who is always in it. */
export function clearBag(game: Game, listed: ReadonlySet<RoleId>): void {
  const always = onlyDemon(listed);
  game.bag = always ? [always] : [];
  game.picked = [];
  takeAllBack(game);
}

/** Another list of characters is used from now on. Whatever is not on it goes back in the box. */
export function followList(game: Game, listed: ReadonlySet<RoleId>, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  if (game.stage !== 'setup') return;
  const gone = [...new Set([...game.bag, ...players(game).flatMap((s) => (s.role ? [s.role] : []))])].filter((id) => !listed.has(id));
  if (gone.length > 0) {
    game.mayLook = false;
    takeOut(game, gone);
  }
  if (game.bag.length === 0) return;
  const always = onlyDemon(listed);
  if (always && !game.bag.some(isDemon)) game.bag.push(always);
  for (const seat of players(game)) if (seat.believes && !listed.has(seat.believes)) seat.believes = null;
  game.bluffs = game.bluffs.filter((id) => listed.has(id));
  if (players(game).some((s) => s.role !== null)) settleSecrets(game, enabled, rng);
}

/**
 * Fills the bag at random from `pool`. Characters in `stay` are kept, and everything else that was in it goes back.
 * Players keep what they have as long as it is still in the game.
 */
export function fillBag(game: Game, pool: ReadonlySet<RoleId>, enabled: ReadonlySet<RoleId>, rng: Rng, stay: readonly RoleId[] = []): void {
  game.bag = generateBag(players(game).length, pool, rng, { chosen: stay, believable: enabled });
  game.picked = game.picked.filter((id) => game.bag.includes(id));
  for (const seat of players(game)) if (seat.role && !game.bag.includes(seat.role)) takeBack(seat);
}

/** What a Drunk or a Marionette believes goes with the character. Whoever becomes one instead believes the same. */
type Beliefs = Partial<Record<RoleId, RoleId>>;
const beliefsIn = (game: Game): Beliefs => Object.fromEntries(players(game).flatMap((s) => (isDupe(s) && s.role && s.believes ? [[s.role, s.believes]] : [])));

// The Marionette ----------------------------------------------------------------------------------

/** Whoever is a Marionette without the Demon next to them. Not how it should be, so the storyteller is told. */
export function strayMarionette(game: Game): { puppet: Seat; demon: Seat } | null {
  const ring = players(game);
  const puppet = ring.find((s) => s.role === 'marionette');
  const demon = ring.find((s) => isDemon(s.role));
  if (!puppet || !demon) return null;
  return beside(ring, demon).includes(puppet) ? null : { puppet, demon };
}

const beside = (ring: readonly Seat[], seat: Seat): Seat[] => {
  const at = ring.indexOf(seat);
  return [ring[(at + 1) % ring.length]!, ring[(at - 1 + ring.length) % ring.length]!];
};

/**
 * Seats the Marionette next to the Demon, by having two players trade characters. Players who were given theirs by hand are
 * left alone, unless that is the only way and `force` says so.
 */
export function seatMarionette(game: Game, rng: Rng, force = false): void {
  const stray = strayMarionette(game);
  if (!stray) return;
  const ring = players(game);
  const { puppet, demon } = stray;
  const free = (seat: Seat) => force || !seat.given;
  const ways = [
    [puppet, beside(ring, demon)],
    [demon, beside(ring, puppet)],
  ] as const;
  for (const [mover, seats] of ways) {
    // Of two places, the one where nobody was given anything by hand.
    const open = seats.filter(free);
    const other = pick(open.some((s) => !s.given) ? open.filter((s) => !s.given) : open, rng);
    if (!free(mover) || !other) continue;
    const { role, believes } = mover;
    Object.assign(mover, { role: other.role, believes: other.believes });
    Object.assign(other, { role, believes });
    return;
  }
}

/** Gives everyone who has nothing yet a character at random, after filling the bag up if there are too few in it. */
export function dealRest(game: Game, pool: ReadonlySet<RoleId>, enabled: ReadonlySet<RoleId>, rng: Rng, beliefs: Beliefs = {}): void {
  const everyone = players(game);
  game.mayLook = false;
  if (game.bag.length < everyone.length) fillBag(game, pool, enabled, rng, game.bag);
  const left = dealOrder(
    game.bag.filter((id) => !everyone.some((s) => s.role === id)),
    rng,
  );
  for (const seat of everyone) if (seat.role === null) seat.role = left.shift() ?? null;
  seatMarionette(game, rng);
  settleSecrets(game, enabled, rng, beliefs);
}

/** Deals everyone a character at random, except the players who were given theirs by hand. */
export function dealBag(game: Game, pool: ReadonlySet<RoleId>, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const beliefs = beliefsIn(game);
  for (const seat of players(game)) if (!seat.given) takeBack(seat);
  dealRest(game, pool, enabled, rng, beliefs);
}

/**
 * Everything the storyteller decides: who those who are mistaken think they are, the red herring, what the Demon may claim, and
 * what some learn on the first night. Keeps choices that are still valid. `beliefs` are for those who have none yet.
 */
export function settleSecrets(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng, beliefs: Beliefs = {}): void {
  const everyone = players(game);
  for (const seat of everyone) {
    if (seat.role === 'lunatic') {
      if (!isDemon(seat.believes)) seat.believes = pickDelusion(game, enabled, rng);
    } else if (!isDupe(seat) || !seat.role) seat.believes = null;
    else {
      const before = seat.believes ?? beliefs[seat.role] ?? null;
      seat.believes = null;
      const all = beliefPool(game, seat, new Set(ROLES.map((r) => r.id)));
      seat.believes = before && all.includes(before) ? before : pickBelief(game, seat, enabled, rng);
    }
  }

  // The Boffin's gift comes first, because it can be the Fortune Teller's ability, with a red herring of its own.
  settleGift(game, enabled, rng);
  const hasTeller = everyone.some((s) => s.role === 'fortuneteller' || gainOf(s)?.source === 'fortuneteller') || game.gift === 'fortuneteller';
  const herring = everyone.find((s) => s.tokens.some((t) => t.kind === 'herring'));
  const herringValid = herring !== undefined && isGood(herring);
  if (!hasTeller || !herringValid) {
    clearTokens(game, (t) => t.kind === 'herring');
    if (hasTeller) setHerring(game, pickHerring(game, rng));
  }

  settleBluffs(game, enabled, rng);
  settleHints(game, enabled, rng);
  settlePlans(game, enabled, rng);
}

/** Three characters that really are not in play. Only what is no longer true is replaced, in its place, so the storyteller's own choices stay. */
function settleBluffs(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const taken = new Set(players(game).flatMap((s) => [s.role, s.believes]));
  const good = game.bluffs.slice(0, BLUFF_COUNT).map((id, i, all) => (taken.has(id) || all.indexOf(id) !== i ? null : id));
  if (good.length === BLUFF_COUNT && !good.includes(null)) return;
  const others = pickBluffs(game, enabled, rng).filter((id) => !good.includes(id));
  game.bluffs = Array.from({ length: BLUFF_COUNT }, (_, i) => good[i] ?? others.shift()!);
}

/** The storyteller decides who a Drunk or a Lunatic thinks they are. If that was one of the Demon's three, another one takes its place there. */
export function setBelief(game: Game, seatId: string, role: RoleId, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const seat = seatById(game, seatId);
  if (!seat) return;
  // Somebody who thought they were the Philosopher does not have to have chosen anything any more.
  if (seat.believes !== role) loseGain(game, seat);
  seat.believes = role;
  // Later on the Demon has seen them, and that cannot be changed.
  if (game.stage !== 'setup') return;
  settleBluffs(game, enabled, rng);
  settleHints(game, enabled, rng);
  settlePlans(game, enabled, rng);
}

/** One of the three characters the Demon may claim. If it is among them already, the two trade places. */
export function setBluff(game: Game, index: number, role: RoleId): void {
  const at = game.bluffs.indexOf(role);
  if (at >= 0) game.bluffs[at] = game.bluffs[index]!;
  game.bluffs[index] = role;
}

export function setHerring(game: Game, seatId: string | null): void {
  clearTokens(game, (t) => t.kind === 'herring');
  if (seatId) placeToken(game, seatId, 'herring', 'fortuneteller');
}

/** What a Philosopher has chosen, entered by hand. Somebody who only thinks they are one gains nothing by it. */
export function chooseAbility(game: Game, seatId: string, role: RoleId, rng: Rng): void {
  const seat = seatById(game, seatId);
  if (!seat) return;
  gain(game, seatId, role, isDupe(seat));
  if (role === 'fortuneteller' && !isDupe(seat) && !players(game).some((s) => s.tokens.some((t) => t.kind === 'herring'))) setHerring(game, pickHerring(game, rng));
}

/** Gives a player a character by hand. A character already held elsewhere trades places. */
export function assignRole(game: Game, seatId: string, role: RoleId | null, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const seat = seatById(game, seatId);
  if (!seat) return;
  if (seat.role === role) {
    // Chosen on purpose, even though it was theirs already.
    if (game.stage === 'setup' && role) seat.given = true;
    return;
  }
  const beliefs = beliefsIn(game);
  if (game.stage === 'setup') game.mayLook = false;
  if (game.stage === 'setup' && role) {
    const holder = players(game).find((s) => s.role === role);
    if (holder && !seat.role) takeBack(holder);
    else if (holder) {
      holder.role = seat.role;
      if (!isMistaken(holder)) holder.believes = null;
      delete holder.turned;
    }
  }
  if (game.stage !== 'setup') loseGain(game, seat);
  seat.role = role;
  // Who they thought they were, and whose side they had changed to, goes with the old character.
  seat.believes = null;
  delete seat.turned;
  if (game.stage === 'setup') {
    if (role) seat.given = true;
    else takeBack(seat);
    if (role && !game.bag.includes(role)) game.bag.push(role);
    tidyBag(game);
    settleSecrets(game, enabled, rng, beliefs);
    return;
  }
  settleMuddle(game, seat);
  if (isDupe(seat)) seat.believes = pickBelief(game, seat, enabled, rng);
  else if (role === 'lunatic') seat.believes = pickDelusion(game, enabled, rng);
}

// Phases ----------------------------------------------------------------------------------------

/** What only lasted until dusk. The Pukka's poison stays until it kills. */
const isOver = (token: Token, night: number): boolean =>
  token.until !== undefined ? token.until <= night : (token.kind === 'poisoned' && token.source !== 'pukka') || token.kind === 'master' || token.kind === 'protected' || token.kind === 'safe';

export function startNight(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  if (game.stage === 'setup') settleSecrets(game, enabled, rng);
  game.stage = 'night';
  game.cycle += 1;
  clearTokens(game, (t) => isOver(t, game.cycle));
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
  // Characters may have changed hands since they were dealt.
  if (step.type === 'demon') settleBluffs(game, enabled, rng);
}

export function goToStep(game: Game, key: string, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const step = nightSteps(game).find((s) => s.key === key);
  if (!step) return;
  game.night.step = key;
  prepareStep(game, step, enabled, rng);
}

/**
 * Somebody whose turn has gone by, but who has to be woken after all. A Ravenkeeper or a Sage, if the storyteller moved a death
 * over to them later on. Or whoever has become the Demon, because the Demon died after their own turn.
 */
export function overdueStep(game: Game, step: Step = currentStep(game)): Step | undefined {
  const steps = nightSteps(game);
  const at = steps.findIndex((s) => s.key === step.key);
  return steps.slice(0, Math.max(0, at)).find((s) => ((s.type === 'role' && (s.role === 'ravenkeeper' || s.role === 'sage')) || s.type === 'become') && !game.night.done.includes(s.key));
}

/** What comes after a step: whoever has been missed, and then the next one that still needs doing. */
export function upcomingStep(game: Game, step: Step = currentStep(game)): Step {
  const steps = nightSteps(game);
  const at = steps.findIndex((s) => s.key === step.key);
  return overdueStep(game, step) ?? steps.slice(at + 1).find((s) => !game.night.done.includes(s.key)) ?? steps[steps.length - 1]!;
}

/** Finishes the step on screen and moves to the next one. */
export function finishStep(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const step = currentStep(game);
  commitStep(game, step);
  goToStep(game, upcomingStep(game, step).key, enabled, rng);
}

/**
 * Goes past the step on screen without waking anybody. Nothing happens that would have happened, and the history says that
 * it was skipped, so nobody has to wonder later whether it was done.
 */
export function skipStep(game: Game, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const step = currentStep(game);
  if (step.type !== 'dusk' && step.type !== 'dawn' && !game.night.done.includes(step.key)) {
    game.night.done.push(step.key);
    const who = step.seats.map((id) => seatName(game, id)).join(', ');
    log(game, `Skipped ${step.type === 'character' ? who : `the ${stepName(step)}, ${who}`}. ${skipNote(game, step)}`);
    game.night.skipped = { ...game.night.skipped, [step.key]: game.log[game.log.length - 1]!.id };
    // Whoever has become the Demon is one all the same. This is only about telling them.
    if (step.type === 'become' && game.pendingDemon === step.seats[0]) game.pendingDemon = null;
  }
  goToStep(game, upcomingStep(game, step).key, enabled, rng);
}

/** The storyteller wants to do it after all. */
export function unskipStep(game: Game, key: string): void {
  const line = game.night.skipped?.[key];
  if (!line) return;
  const { [key]: _, ...rest } = game.night.skipped!;
  game.night.skipped = rest;
  game.night.done = game.night.done.filter((k) => k !== key);
  game.log = game.log.filter((entry) => entry.id !== line);
  if (key.startsWith('become:')) game.pendingDemon = key.slice('become:'.length);
}

/** Someone dies by the storyteller's hand. A Ravenkeeper is woken right away if their turn has already gone by. */
export function dieByHand(game: Game, seatId: string, enabled: ReadonlySet<RoleId>, rng: Rng): void {
  const seat = seatById(game, seatId);
  if (seat && wouldFeign(game, seat, 'ability')) feign(game, seatId);
  else killSeat(game, seatId);
  const missed = game.stage === 'night' ? overdueStep(game) : undefined;
  if (missed) goToStep(game, missed.key, enabled, rng);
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

/**
 * The storyteller goes back a step while getting ready. That does not make anybody forget the character they have seen in the
 * meantime. `later` is how things stood before going back.
 */
export function keepTold(game: Game, later: Game): void {
  if (game.stage !== 'setup') return;
  for (const seat of players(game)) seat.told = seatById(later, seat.id)?.told ?? seat.told;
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
  clearTokens(game, (t) => ['protected', 'safe', 'executed', 'gossiped', 'cursed'].includes(t.kind));
  game.stage = 'day';
  game.day = emptyDay();
  // In seat order, because the order in which they died would say who did it.
  game.night.deaths = inSeatOrder(game, game.night.deaths);
  const { deaths, revived = [] } = game.night;
  const list = (ids: readonly string[]) => ids.map((id) => seatName(game, id)).join(', ');
  log(game, deaths.length === 0 ? 'Nobody died in the night.' : `Died in the night: ${list(deaths)}.`);
  const back = revived.filter((id) => seatById(game, id)?.alive);
  game.night.revived = inSeatOrder(game, back);
  if (back.length > 0) log(game, `Alive again: ${list(game.night.revived)}.`);
}

export function announceDeaths(game: Game): void {
  for (const seat of game.seats) seat.shownDead = !isAlive(seat);
  game.day.morning = 'news';
}

export function openDay(game: Game): void {
  announceDeaths(game);
  game.day.morning = 'open';
}

/** Closes the day's executions with today's result, or with nobody. `lives` is for the storyteller to say, and otherwise up to the rules. */
export function closeDay(game: Game, seatId: string | null, lives?: boolean): void {
  if (!game.day.execution) execute(game, seatId, (seatId ? 'vote' : 'none') satisfies Execution['cause'], lives);
  game.win = checkWin(game, { dayOver: true });
}

export function endGame(game: Game, win: Win): void {
  game.win = win;
  game.stage = 'over';
  for (const seat of game.seats) seat.shownDead = !seat.alive;
  log(game, `${win.team === 'good' ? 'Good' : 'Evil'} wins. ${win.reason}`);
}
