import { actOf, flawIn, goonAmong, isGiven, namesOf, trial, turnOf, type Choice, type Decision, type Outcome, type Step, type Turn } from './acts';
import { awake } from './acts/bmr';
import { blowsOf, pukkaStrikes, pukkaVictim } from './acts/demons';
import type { ShowCard } from './cards';
import { isPairRole, plannedAnswer } from './hints';
import { blameDemon, killSeat, log, placeToken, resolveAttack, reviveSeat, type Attack } from './effects';
import { FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER } from './order';
import { plannedGrandchild } from './plans';
import { pick, type Rng } from './random';
import { PAIRS, rollRegisters, type PairTeam } from './readings';
import { ROLES, isDemon, isMinion, isRole, roleName, roleOf } from './roles';
import { actingRole, can, choseTonight, chosenBy, disguiseOf, gainOf, giftOf, has, hasSign, inSeatOrder, isAlive, isDupe, isImpaired, knowsCharacter, players, seatById, seatName, sideOf } from './seating';
import { canClaim, evilLearns } from './setup';
import type { Answer, Game, RoleId, Seat } from './types';

export { executedToday, type Choice, type Decision, type Outcome, type Step } from './acts';

const EVERYBODY: ReadonlySet<RoleId> = new Set(ROLES.map((r) => r.id));

// Who wakes when ----------------------------------------------------------------------------------

const plain = (key: string, type: Step['type'], seats: string[] = [], role: RoleId | null = null): Step => ({ key, type, role, seats, impaired: false });

/** Whose turn this player takes. A Drunk or a Marionette takes the one they believe in, and a Lunatic has one of their own. */
const plays = (seat: Seat): RoleId | null => (isDupe(seat) ? seat.believes : seat.role);

/** The Minions who know that they are one, so they meet the Demon and each other. */
const awareMinions = (game: Game): string[] =>
  players(game)
    .filter((s) => isMinion(s.role) && s.role !== 'marionette')
    .map((s) => s.id);

/** The Exorcist has found them, so they do not act tonight. */
const isStopped = (game: Game, seat: Seat): boolean => hasSign(game, seat, 'exorcised');

/**
 * Who wakes tonight, in order. Rebuilt from the game after every change, so a player killed by the Demon
 * drops out of the rest of the night, and a new Demon is slotted in to be told.
 */
export function nightSteps(game: Game): Step[] {
  const first = game.cycle === 1;
  const everyone = players(game);
  const done = new Set(game.night.done);
  const steps: Step[] = [];
  const add = (step: Step): void => {
    steps.push(step);
    const { goon } = game.night;
    // A Goon who changes sides hears of it as soon as whoever did it is asleep again.
    if (goon?.changed && goon.after === step.key) steps.push(plain(`turned:${goon.seat}`, 'turned', [goon.seat], 'goon'));
  };
  add(plain('dusk', 'dusk'));

  // Night one opens by waking everybody in turn to see who they are. Anyone who knows already is left out.
  if (first)
    for (const seat of everyone) {
      const key = `character:${seat.id}`;
      if (seat.role !== null && (done.has(key) || !knowsCharacter(seat))) add(plain(key, 'character', [seat.id]));
    }

  const turn = (role: RoleId, seat: Seat): Step => {
    const key = `${role}:${seat.id}`;
    const act = actOf(role);
    const quiet = act?.quiet === true;
    const chosen = !quiet && act?.choice ? (game.night.answers[key]?.targets ?? []) : [];
    const weak = plays(seat) === role ? isImpaired(game, seat) : !can(game, seat, role);
    return { key, type: 'role', role, seats: [seat.id], impaired: weak || goonAmong(game, key, chosen) >= 0, ...(quiet ? { quiet: true as const } : {}) };
  };
  const isDue = (role: RoleId, seat: Seat): boolean => {
    const act = actOf(role);
    // What a Philosopher has chosen comes on top, and so does what the Demon has from the Boffin. If the Exorcist has found
    // them, they do not wake up for that either.
    const takes = plays(seat) === role || chosenBy(seat) === role || (has(game, seat, role) && !isStopped(game, seat));
    return act !== undefined && takes && (seat.alive || act.dead === true) && (act.due?.(game, seat) ?? true);
  };
  // Somebody who only learns something on the first night, and has this ability since tonight, learns it now.
  const belated = (role: RoleId | null | undefined, seat: Seat): void => {
    if (role && roleOf(role).wakes === 'first' && !OTHER_NIGHT_ORDER.includes(role) && (done.has(`${role}:${seat.id}`) || isDue(role, seat))) add(turn(role, seat));
  };
  const become = (seat: Seat): Step => plain(`become:${seat.id}`, 'become', [seat.id], seat.role);

  // Only one Demon acts in a night, even if somebody else becomes the Demon partway through.
  const acted = game.night.done.find((key) => {
    const [what] = key.split(':');
    return what === 'stopped' || (isRole(what) && isDemon(what));
  });
  const actor = seatById(game, acted?.slice(acted.indexOf(':') + 1));

  for (const slot of first ? FIRST_NIGHT_ORDER : OTHER_NIGHT_ORDER) {
    if (slot === 'boffin') {
      const demon = everyone.find((s) => isDemon(s.role));
      for (const seat of everyone) if (seat.role === 'boffin' && game.gift && demon) add(plain(`gift:${seat.id}`, 'gift', [seat.id, demon.id], 'boffin'));
      continue;
    }
    if (slot === 'minioninfo') {
      const minions = awareMinions(game);
      if (first && evilLearns(game) && minions.length > 0) add(plain('minions', 'minions', minions));
      continue;
    }
    if (slot === 'demoninfo') {
      const demons = everyone.filter((s) => isDemon(s.role)).map((s) => s.id);
      if (first && demons.length > 0 && (evilLearns(game) || everyone.some((s) => s.role === 'lunatic' || s.role === 'marionette'))) add(plain('demon', 'demon', demons));
      continue;
    }
    if (slot === 'scarletwoman') {
      // Someone who became the Demon since last night has to be told before they act.
      for (const seat of everyone) {
        const told = done.has(`become:${seat.id}`);
        if ((game.pendingDemon === seat.id && !acted) || (told && (!acted || actor?.id === seat.id))) add(become(seat));
      }
      continue;
    }
    if (isDemon(slot)) {
      if (acted) {
        if (!actor || (acted.startsWith('stopped') ? actor.role : acted.slice(0, acted.indexOf(':'))) !== slot) continue;
        add(acted.startsWith('stopped') ? plain(acted, 'stopped', [actor.id], slot) : turn(slot, actor));
        for (const heir of everyone) if (heir.id !== actor.id && (game.pendingDemon === heir.id || done.has(`become:${heir.id}`))) add(become(heir));
        continue;
      }
      for (const seat of everyone) {
        if (seat.role !== slot || !seat.alive) continue;
        if (isStopped(game, seat)) add(plain(`stopped:${seat.id}`, 'stopped', [seat.id], slot));
        else if (isDue(slot, seat)) add(turn(slot, seat));
      }
      continue;
    }
    if (slot === 'lunatic' && first && evilLearns(game)) for (const seat of everyone) if (seat.role === 'lunatic') add(plain(`fooled:${seat.id}`, 'fooled', [seat.id], 'lunatic'));
    for (const seat of everyone) {
      if (!done.has(`${slot}:${seat.id}`) && !isDue(slot, seat)) continue;
      add(turn(slot, seat));
      // On the first night this is part of what the Demon is told anyway.
      if (slot === 'lunatic' && !first) {
        const demons = everyone.filter((s) => isDemon(s.role) && s.alive).map((s) => s.id);
        if (demons.length > 0) add(plain(`report:${seat.id}`, 'report', demons, 'lunatic'));
      }
    }
    if (slot === 'philosopher' && !first) for (const seat of everyone) if (choseTonight(game, seat)) belated(gainOf(seat)?.source, seat);
    // Back from the dead.
    if (slot === 'professor')
      for (const id of game.night.revived ?? []) {
        const seat = seatById(game, id);
        if (seat) belated(plays(seat), seat);
      }
  }

  add(plain('dawn', 'dawn'));
  return steps;
}

awake.tonight = (game, id) =>
  nightSteps(game).some((s) => s.seats[0] === id && !s.quiet && game.night.skipped?.[s.key] === undefined && (s.type === 'role' || s.type === 'gift' || (s.type === 'become' && becameByOwnAbility(game, id))));
const becameByOwnAbility = (game: Game, id: string): boolean => seatById(game, id)?.tokens.some((t) => t.kind === 'newdemon' && t.source === 'scarletwoman') ?? false;

/** What a step is called, for a button or the history. */
export function stepName(step: Step): string {
  switch (step.type) {
    case 'minions':
      return 'Minions';
    case 'demon':
    case 'stopped':
      return 'Demon';
    case 'become':
      return 'New Demon';
    case 'report':
      return 'Tell the Demon';
    case 'fooled':
      return 'Lunatic';
    case 'turned':
      return 'Goon';
    case 'gift':
      return 'Boffin';
    case 'role':
      return step.role ? roleName(step.role) : '';
    default:
      return step.type;
  }
}

/** Where a step stands. Showing characters is counted by itself, apart from the rest of the night. */
export function progress(steps: readonly Step[], step: Step): { at: number; of: number } {
  const part = steps.filter((s) => (s.type === 'character') === (step.type === 'character'));
  return { at: part.findIndex((s) => s.key === step.key) + 1, of: part.length };
}

// What a step is about ----------------------------------------------------------------------------

/** What the woken player is asked for. Null if there is nothing to ask. */
export const choiceOf = (game: Game, step: Step): Choice | null => (step.type === 'role' ? (actOf(step.role)?.choice?.(game, step) ?? null) : null);

/** What is left to the storyteller. */
export function decisionOf(game: Game, step: Step, answer: Answer): Decision | null {
  const turn = step.type === 'role' ? turnOf(game, step, answer) : null;
  return (turn && actOf(step.role)?.decision?.(turn)) ?? null;
}

export const pairTeamOf = (step: Step): PairTeam | null => (step.type === 'role' && isPairRole(step.role) ? PAIRS[step.role] : null);

/** The player is shown two others, and the storyteller may change who they are. */
export const showsTwo = (step: Step): boolean => pairTeamOf(step) !== null || (step.type === 'role' && step.role === 'sage');

/** Steps whose content the app decides (as opposed to a player's own choice). */
export const givesInfo = (step: Step): boolean => step.type === 'role' && actOf(step.role)?.informs === true;

/** The characters whose switches would change this reading, so the storyteller only sees the ones that matter. */
export function relevantRegisters(game: Game, step: Step, answer: Answer): Array<'recluse' | 'spy'> {
  const reading = actOf(step.role)?.reading;
  const turn = turnOf(game, step, answer);
  if (!answer.truthful || step.type !== 'role' || !reading || !turn) return [];
  return players(game)
    .flatMap((s) => disguiseOf(game, s) ?? [])
    .filter((as) => reading(turn, { ...answer.registers, [as]: !answer.registers[as] }) !== reading(turn, answer.registers));
}

// Answers -----------------------------------------------------------------------------------------

export const blankAnswer = (): Answer => ({
  targets: [],
  role: null,
  number: null,
  yes: null,
  none: false,
  truthful: true,
  registers: { recluse: false, spy: false },
  bounce: null,
  heir: null,
});

/** First answer for a step: everything the storyteller would otherwise have to make up on the spot. */
export function autoAnswer(game: Game, step: Step, enabled: ReadonlySet<RoleId>, rng: Rng): Answer {
  const answer = { ...blankAnswer(), truthful: !step.impaired, registers: rollRegisters(rng) };
  // What the storyteller has seen, and maybe changed, before the game began.
  const planned = game.cycle === 1 && step.seats.every((id) => actingRole(seatById(game, id)!) === step.role);
  const plan = !planned ? null : isPairRole(step.role) ? plannedAnswer(game, step.role, step.impaired) : step.role === 'grandmother' ? plannedGrandchild(game, step.impaired) : null;
  if (!plan) return fillAnswer(game, step, answer, enabled, rng);
  // The right player, but still a wrong character to go with them.
  const open = step.role === 'grandmother' && plan.role === null;
  return open ? fillAnswer(game, step, { ...answer, ...plan }, enabled, rng) : { ...answer, ...plan };
}

/** Works out everything that follows from the players chosen, the truth switch and the misregister switches. */
export function fillAnswer(game: Game, step: Step, answer: Answer, enabled: ReadonlySet<RoleId>, rng: Rng): Answer {
  const turn = step.type === 'role' ? turnOf(game, step, answer) : null;
  return (turn && actOf(step.role)?.fill?.(turn, enabled, rng)) ?? answer;
}

/** Somebody has to name a character in this turn. */
export const namesCharacter = (step: Step): boolean => step.type === 'role' && actOf(step.role)?.tap !== undefined;

/** Whether they can name this one. Some have to choose somebody good, and that cannot be a character nobody knows they have. */
export const canName = ({ good }: Pick<Choice, 'good'>, role: RoleId): boolean => !good || (canClaim(role) && role !== 'philosopher');

/** Whether that character is what they are asked for now. If it is about a player, they point at that player first, as everybody does. */
export function isNaming(game: Game, step: Step): boolean {
  const choice = choiceOf(game, step);
  return choice?.guess !== undefined && (game.night.answers[step.key]?.targets.length ?? 0) >= choice.count;
}

/** Whether the storyteller still has to do something before moving on. */
export function isWaiting(game: Game, step: Step, answer: Answer | undefined): boolean {
  const choice = choiceOf(game, step);
  if (!choice || (choice.optional && answer?.pass)) return false;
  return (answer?.targets.length ?? 0) < choice.count || (choice.guess !== undefined && !answer?.role);
}

/** A sensible random choice for an undecided player: living players other than themselves. */
export function randomTargets(game: Game, step: Step, rng: Rng): string[] {
  const choice = choiceOf(game, step);
  if (!choice) return [];
  const free = players(game).filter((s) => !choice.blocked.includes(s.id));
  const others = free.filter((s) => isAlive(s) && !step.seats.includes(s.id));
  const options = (others.length >= choice.count ? others : free).map((s) => s.id);
  const out: string[] = [];
  while (out.length < choice.count && options.length > 0) {
    const id = pick(options, rng)!;
    options.splice(options.indexOf(id), 1);
    out.push(id);
  }
  return out;
}

// Cards -------------------------------------------------------------------------------------------

/** What the woken player should see, one card at a time. `listed` are the characters they can choose from, if they name one. */
export function cardsFor(game: Game, step: Step, answer: Answer | undefined, listed: ReadonlySet<RoleId> = EVERYBODY): ShowCard[] {
  const self = seatById(game, step.seats[0]);
  switch (step.type) {
    case 'character': {
      const role = self ? actingRole(self) : null;
      return role ? [{ kind: 'role', lead: 'You are the', role, own: true }] : [];
    }
    case 'minions': {
      const demons = players(game).filter((s) => isDemon(s.role));
      const cards: ShowCard[] = [{ kind: 'seats', lead: 'This is the Demon', seats: demons.map((s) => s.id) }];
      if (step.seats.length > 1) cards.push({ kind: 'seats', lead: 'These are the Minions', seats: inSeatOrder(game, step.seats) });
      return cards;
    }
    case 'demon': {
      const minions = evilLearns(game) ? awareMinions(game) : [];
      const cards: ShowCard[] = [...(minions.length > 0 ? [theirMinions(minions)] : []), ...puppets(game, self), ...(evilLearns(game) ? [notInPlay(game.bluffs)] : [])];
      for (const lunatic of players(game).filter((s) => s.role === 'lunatic')) {
        cards.push({ kind: 'seats', lead: 'They think they are you. This is the', role: 'lunatic', seats: [lunatic.id] });
        cards.push(...lunaticChose(game, lunatic.id));
      }
      return cards;
    }
    case 'fooled': {
      const told = game.delusion;
      return told ? [theirMinions(told.minions), notInPlay(told.bluffs)] : [];
    }
    case 'gift':
      return game.gift ? [{ kind: 'role', lead: 'The Demon also has the ability of the', role: game.gift }] : [];
    case 'report':
      return lunaticChose(game, step.key.slice('report:'.length));
    case 'stopped': {
      const exorcist = seatById(game, self?.tokens.find((t) => t.kind === 'exorcised')?.by);
      return [{ kind: 'seats', lead: 'You do nothing tonight. You were found by the', role: 'exorcist', seats: exorcist ? [exorcist.id] : [] }];
    }
    case 'become': {
      const gift = self && giftOf(game, self);
      return [{ kind: 'role', lead: 'You are now the', role: self?.role ?? 'imp', own: true }, ...puppets(game, self), ...(gift ? [{ kind: 'role' as const, lead: 'You also have the ability of the', role: gift }] : [])];
    }
    case 'turned':
      return self ? [{ kind: 'text', lead: `You are ${sideOf(self)} now`, note: `You win with the ${sideOf(self)} team. You are still the ${roleName(self.role ?? 'goon')}.` }] : [];
    case 'role': {
      const act = actOf(step.role);
      const choice = choiceOf(game, step);
      const cards: ShowCard[] = [];
      const maybe = choice?.optional ? { optional: true as const } : {};
      if (choice && choice.count > 0) cards.push({ kind: 'choose', lead: choice.lead, count: choice.count, blocked: [...choice.blocked], ...maybe });
      if (choice?.guess) cards.push({ kind: 'guess', lead: choice.guess, roles: ROLES.filter((r) => listed.has(r.id) && canName(choice, r.id)).map((r) => r.id), ...maybe });
      const turn = answer ? turnOf(game, step, answer) : null;
      return turn && act?.cards ? [...cards, ...act.cards(turn)] : cards;
    }
    default:
      return [];
  }
}

// What a Demon is told on the first night, and what a Lunatic is made to believe.
const theirMinions = (minions: readonly string[]): ShowCard => ({ kind: 'seats', lead: minions.length === 1 ? 'This is your Minion' : 'These are your Minions', seats: [...minions] });
const notInPlay = (bluffs: readonly RoleId[]): ShowCard => ({ kind: 'roles', lead: 'These characters are not in play', roles: [...bluffs] });

/** The Marionette, for whoever is the Demon. */
const puppets = (game: Game, demon: Seat | undefined): ShowCard[] =>
  players(game)
    .filter((s) => s.role === 'marionette' && s.id !== demon?.id)
    .map((s) => ({ kind: 'seats', lead: 'They do not know it, but this is your', role: 'marionette', seats: [s.id] }));

/** Whom the Lunatic has attacked tonight, for the real Demon. Nothing as long as they have not been asked. */
function lunaticChose(game: Game, lunatic: string): ShowCard[] {
  const key = `lunatic:${lunatic}`;
  const answer = game.night.answers[key];
  if (!answer || !game.night.done.includes(key) || game.night.skipped?.[key]) return [];
  return [
    answer.targets.length > 0
      ? { kind: 'seats', lead: 'The Lunatic has chosen', seats: inSeatOrder(game, answer.targets) }
      : { kind: 'text', lead: 'The Lunatic has chosen nobody' },
  ];
}

// Making it happen --------------------------------------------------------------------------------

/** What comes of this turn, before it is over. */
export function outcomeOf(game: Game, step: Step, answer: Answer): Outcome[] {
  const turn = step.type === 'role' ? turnOf(game, step, answer) : null;
  return (turn && actOf(step.role)?.outcome?.(turn)) ?? [];
}

/** Applies a finished step: tokens, deaths, role changes and the private log. */
export function commitStep(game: Game, step: Step): void {
  if (game.night.done.includes(step.key)) return;
  game.night.done.push(step.key);
  const answer = game.night.answers[step.key];
  const who = namesOf(game, step.seats).replace(/ and /, ', ');
  const self = seatById(game, step.seats[0]);

  switch (step.type) {
    case 'character':
      if (self) self.told = actingRole(self);
      return;
    case 'minions':
      return log(game, `Minions (${who}) met the Demon.`);
    case 'demon': {
      const others = players(game).filter((s) => s.role === 'lunatic' || s.role === 'marionette');
      const told = evilLearns(game) ? `${who} was shown the Minions, and ${game.bluffs.map(roleName).join(', ')} as not in play.` : `${who} was told who the ${others.map((s) => roleName(s.role!)).join(' and the ')} is.`;
      return log(game, told);
    }
    case 'gift':
      return log(game, `${who} were shown that the Demon also has the ability of the ${game.gift ? roleName(game.gift) : ''}.`);
    case 'fooled':
      return log(game, `${who}, the Lunatic, was told that ${namesOf(game, game.delusion?.minions ?? [])} would be their Minions.`);
    case 'report':
      return log(game, `${who} was told whom the Lunatic chose.`);
    case 'become':
      if (game.pendingDemon === self?.id) game.pendingDemon = null;
      if (self) self.told = self.role;
      return log(game, `${who} was told they are now the ${roleName(self?.role ?? 'imp')}.`);
    case 'turned':
      return log(game, `${who}, the ${roleName(self?.role ?? 'goon')}, was told that they are ${self ? sideOf(self) : 'good'} now.`);
    case 'stopped': {
      const lost = self?.role === 'pukka' ? pukkaVictim(game, self) : undefined;
      log(game, `${who}, ${roleName(step.role ?? 'imp')}, was stopped by the Exorcist.${lost ? ` The poison still reached ${seatName(game, lost.id)}.` : ''}`);
      if (self?.role === 'pukka') pukkaStrikes(game, self, !isImpaired(game, self));
      return;
    }
    case 'role': {
      const turn = self && answer ? turnOf(game, step, answer) : null;
      if (turn && step.role) commitTurn(turn, step.role);
    }
  }
}

function commitTurn(turn: Turn, role: RoleId): void {
  const { game, step, self, who, answer } = turn;
  const act = actOf(role);
  const given = isGiven(step, self);
  const weak = flawIn(game, step);
  const goon = act?.choice && !act.quiet ? goonAmong(game, step.key, answer.targets) : -1;
  const before = [...game.night.deaths];

  act?.commit?.(turn, (line) => log(game, `${who}, ${given && self.role ? `${roleName(self.role)} with the ability of the ` : ''}${roleName(role)}${weak ? ` (${weak})` : ''}, ${line}`));

  game.memory = {
    ...game.memory,
    [step.key]: { cycle: game.cycle, targets: [...answer.targets], killed: game.night.deaths.filter((id) => !before.includes(id)) },
  };
  if (goon >= 0) meetGoon(game, step, self, answer.targets[goon]!);
}

/** Whoever chose the Goon first is drunk until tomorrow evening, and the Goon is on their side from now on. */
function meetGoon(game: Game, step: Step, chooser: Seat, id: string): void {
  const goon = seatById(game, id);
  if (!goon) return;
  // A Demon who has this from the Boffin stays evil.
  const [before, side] = [sideOf(goon), isDemon(goon.role) ? sideOf(goon) : sideOf(chooser)];
  if (side !== before) {
    if (side === 'good') delete goon.turned;
    else goon.turned = side;
  }
  if (goon.alive) placeToken(game, chooser.id, 'drunk', 'goon', { by: id, until: game.cycle + 1 });
  game.night.goon = { seat: id, after: step.key, changed: before !== side };
  log(game, `${seatName(game, id)}, ${goon.role === 'goon' ? 'the Goon' : 'with the ability of the Goon'}, made ${seatName(game, chooser.id)} drunk${before !== side ? `, and is ${side} now` : ''}.`);
}

// The Mayor ---------------------------------------------------------------------------------------

/** What the Demon's first choice does. */
export const attackOf = (game: Game, step: Step, answer: Answer): Attack | null =>
  step.type === 'role' && isDemon(step.role) && step.seats[0] && answer.targets[0] ? resolveAttack(game, step.seats[0], answer.targets[0]) : null;

/** The Mayor, if the Demon has attacked them, and who could die instead. Null if nobody can choose anything here. */
export function mayorAttacked(game: Game, step: Step, answer: Answer): { mayor: string; candidates: string[] } | null {
  const turn = step.type === 'role' && isDemon(step.role) && step.role !== 'pukka' ? turnOf(game, step, answer) : null;
  for (const { target, attack } of turn ? blowsOf(turn) : []) if (attack.kind === 'mayor') return { mayor: target, candidates: attack.candidates };
  return null;
}

/** The same for an attack that is over, as things were before anybody died of it. */
export function mayorWasAttacked(game: Game, step: Step, answer: Answer): { mayor: string; candidates: string[] } | null {
  if (step.type !== 'role' || !isDemon(step.role)) return null;
  const before = trial(game);
  for (const id of game.memory?.[step.key]?.killed ?? [answer.bounce ?? answer.targets[0] ?? '']) if (before.night.deaths.includes(id)) reviveSeat(before, id);
  return mayorAttacked(before, step, answer);
}

/** The Mayor's death goes to somebody else after all, or back to the Mayor, when the Demon's turn is already over. */
export function moveDeath(game: Game, step: Step, to: string): void {
  const answer = game.night.answers[step.key];
  const mayor = answer?.targets.find((id) => has(game, seatById(game, id)!, 'mayor')) ?? answer?.targets[0];
  if (!answer || !mayor) return;
  const from = answer.bounce ?? mayor;
  if (from === to) return;
  reviveSeat(game, from);
  killSeat(game, to);
  blameDemon(game, to);
  answer.bounce = to === mayor ? null : to;
  const memory = game.memory?.[step.key];
  if (memory?.killed) memory.killed = [...memory.killed.filter((id) => id !== from), to];
  log(game, `${seatName(game, to)} died instead of ${seatName(game, from)}.`);
}
