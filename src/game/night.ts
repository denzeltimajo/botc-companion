import type { ShowCard } from './cards';
import { clearTokens, killSeat, log, passDemon, placeToken, resolveAttack, reviveSeat, type Attack } from './effects';
import { chance, pick, type Rng } from './random';
import {
  chefCeiling,
  chefCount,
  demonAmong,
  empathCount,
  falseNumber,
  falsePair,
  falseRole,
  rollRegisters,
  shownRole,
  truePair,
  type PairTeam,
} from './readings';
import { FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER, roleName, teamOf } from './roles';
import { actingRole, alivePlayers, isImpaired, isPoisoned, knowsCharacter, players, seatById, seatName } from './seating';
import { evilLearns } from './setup';
import type { Answer, Game, RoleId, Seat } from './types';

export interface Step {
  key: string;
  /** `character` shows one player who they are, at the very start. */
  type: 'dusk' | 'character' | 'minions' | 'demon' | 'role' | 'become' | 'dawn';
  /** The character taking its turn. For a Drunk, the one they believe they are. */
  role: RoleId | null;
  /** Who wakes up. */
  seats: string[];
  /** Drunk or poisoned. */
  impaired: boolean;
}

export interface Choice {
  count: 1 | 2;
  /** The player may not choose themselves. */
  notSelf: boolean;
  lead: string;
}

const CHOICES: Partial<Record<RoleId, Choice>> = {
  poisoner: { count: 1, notSelf: false, lead: 'Choose a player to poison' },
  monk: { count: 1, notSelf: true, lead: 'Choose a player to protect' },
  imp: { count: 1, notSelf: false, lead: 'Choose a player to kill' },
  ravenkeeper: { count: 1, notSelf: false, lead: 'Choose a player to learn about' },
  fortuneteller: { count: 2, notSelf: false, lead: 'Choose two players' },
  butler: { count: 1, notSelf: true, lead: 'Choose your master' },
};

const PAIRS: Partial<Record<RoleId, PairTeam>> = {
  washerwoman: 'townsfolk',
  librarian: 'outsider',
  investigator: 'minion',
};

export const choiceOf = (step: Step): Choice | null =>
  step.type === 'role' && step.role ? (CHOICES[step.role] ?? null) : null;

export const pairTeamOf = (step: Step): PairTeam | null =>
  step.type === 'role' && step.role ? (PAIRS[step.role] ?? null) : null;

/** Steps whose content the app decides (as opposed to a player's own choice). */
export const givesInfo = (step: Step): boolean =>
  step.type === 'role' &&
  step.role !== null &&
  ['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'ravenkeeper'].includes(step.role);

const plain = (key: string, type: Step['type'], seats: string[] = []): Step => ({
  key,
  type,
  role: null,
  seats,
  impaired: false,
});

/**
 * Who wakes tonight, in order. Rebuilt from the game after every change, so a player killed by the Imp
 * drops out of the rest of the night, and a new Demon is slotted in to be told.
 */
export function nightSteps(game: Game): Step[] {
  const first = game.cycle === 1;
  const everyone = players(game);
  const done = new Set(game.night.done);
  const steps: Step[] = [plain('dusk', 'dusk')];

  // Night one opens by waking everybody in turn to see who they are. Anyone who knows already is left out.
  if (first)
    for (const seat of everyone) {
      const key = `character:${seat.id}`;
      if (seat.role !== null && (done.has(key) || !knowsCharacter(seat))) steps.push(plain(key, 'character', [seat.id]));
    }

  if (first && evilLearns(game)) {
    const minions = everyone.filter((s) => s.role !== null && teamOf(s.role) === 'minion').map((s) => s.id);
    const demons = everyone.filter((s) => s.role === 'imp').map((s) => s.id);
    if (minions.length > 0) steps.push(plain('minions', 'minions', minions));
    if (demons.length > 0) steps.push(plain('demon', 'demon', demons));
  }

  const roleStep = (role: RoleId, seat: Seat): Step => ({
    key: `${role}:${seat.id}`,
    type: 'role',
    role,
    seats: [seat.id],
    impaired: isImpaired(seat),
  });
  const becomeStep = (id: string): Step => ({ ...plain(`become:${id}`, 'become', [id]), role: 'imp' });
  const impDone = game.night.done.find((key) => key.startsWith('imp:'));

  for (const role of first ? FIRST_NIGHT_ORDER : OTHER_NIGHT_ORDER) {
    if (role === 'scarletwoman') {
      // Someone who became the Demon since last night has to be told before they act.
      for (const seat of everyone) {
        const told = done.has(`become:${seat.id}`);
        if ((game.pendingDemon === seat.id && !impDone) || (told && (!impDone || impDone === `imp:${seat.id}`)))
          steps.push(becomeStep(seat.id));
      }
      continue;
    }
    if (role === 'imp') {
      // Only one kill per night, even if the Demon role moves partway through.
      if (impDone) {
        const seat = seatById(game, impDone.slice('imp:'.length));
        if (seat) steps.push(roleStep('imp', seat));
        for (const heir of everyone) {
          const told = done.has(`become:${heir.id}`);
          if (heir.id !== seat?.id && (game.pendingDemon === heir.id || told)) steps.push(becomeStep(heir.id));
        }
      } else {
        for (const seat of everyone) if (seat.role === 'imp' && seat.alive) steps.push(roleStep('imp', seat));
      }
      continue;
    }
    for (const seat of everyone) {
      const key = `${role}:${seat.id}`;
      if (done.has(key)) {
        steps.push(roleStep(role, seat));
        continue;
      }
      if (actingRole(seat) !== role) continue;
      if (role === 'ravenkeeper') {
        if (game.night.deaths.includes(seat.id)) steps.push(roleStep(role, seat));
        continue;
      }
      if (!seat.alive) continue;
      if (role === 'undertaker' && !executedToday(game)) continue;
      steps.push(roleStep(role, seat));
    }
  }

  steps.push(plain('dawn', 'dawn'));
  return steps;
}

/** Where a step stands. Showing characters is counted by itself, apart from the rest of the night. */
export function progress(steps: readonly Step[], step: Step): { at: number; of: number } {
  const part = steps.filter((s) => (s.type === 'character') === (step.type === 'character'));
  return { at: part.findIndex((s) => s.key === step.key) + 1, of: part.length };
}

/** The player whose execution the Undertaker learns about tonight. */
export function executedToday(game: Game): Seat | undefined {
  const execution = game.day.execution;
  return execution?.died ? seatById(game, execution.seat) : undefined;
}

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
  return fillAnswer(game, step, answer, enabled, rng);
}

/** Works out everything that follows from the players chosen, the truth switch and the misregister switches. */
export function fillAnswer(game: Game, step: Step, answer: Answer, enabled: ReadonlySet<RoleId>, rng: Rng): Answer {
  const self = step.seats[0];
  if (step.type !== 'role' || !step.role || !self) return answer;
  const { truthful, registers, targets } = answer;

  switch (step.role) {
    case 'washerwoman':
    case 'librarian':
    case 'investigator': {
      const team = PAIRS[step.role]!;
      const reading = truthful
        ? truePair(game, self, team, registers, enabled, rng)
        : falsePair(game, self, team, step.role, enabled, rng);
      return { ...answer, role: reading.role, targets: reading.targets, none: reading.none };
    }
    case 'chef': {
      const truth = chefCount(game, registers);
      return { ...answer, number: truthful ? truth : falseNumber(truth, chefCeiling(game), rng) };
    }
    case 'empath': {
      const truth = empathCount(game, self, registers);
      return { ...answer, number: truthful ? truth : falseNumber(truth, 2, rng) };
    }
    case 'fortuneteller': {
      if (targets.length < 2) return { ...answer, yes: null };
      const truth = demonAmong(game, targets, registers);
      return { ...answer, yes: truthful ? truth : !truth };
    }
    case 'undertaker': {
      const executed = executedToday(game);
      if (!executed) return answer;
      return {
        ...answer,
        targets: [executed.id],
        role: truthful
          ? shownRole(game, executed.id, registers, enabled, rng)
          : falseRole(executed.role, step.role, enabled, rng),
      };
    }
    case 'ravenkeeper': {
      const target = seatById(game, targets[0]);
      if (!target) return { ...answer, role: null };
      return {
        ...answer,
        role: truthful
          ? shownRole(game, target.id, registers, enabled, rng)
          : falseRole(target.role, step.role, enabled, rng),
      };
    }
    case 'imp': {
      const attack = attackOf(game, step, answer);
      return {
        ...answer,
        bounce: attack?.kind === 'mayor' && chance(0.5, rng) ? (pick(attack.candidates, rng) ?? null) : null,
        heir: attack?.kind === 'passes' ? (pick(attack.heirs, rng) ?? null) : null,
      };
    }
    default:
      return answer;
  }
}

/** The Demon's attack as it was before anybody died of it. */
export function attackAsMade(game: Game, step: Step, answer: Answer): Attack | null {
  const victim = answer.bounce ?? answer.targets[0];
  if (step.role !== 'imp' || !victim) return null;
  const before = structuredClone(game);
  if (before.night.deaths.includes(victim)) reviveSeat(before, victim);
  return attackOf(before, step, answer);
}

/** The Mayor's death goes to somebody else after all, or back to the Mayor, when the Demon's turn is already over. */
export function moveDeath(game: Game, step: Step, to: string): void {
  const answer = game.night.answers[step.key];
  const mayor = answer?.targets[0];
  if (!answer || !mayor) return;
  const from = answer.bounce ?? mayor;
  if (from === to) return;
  reviveSeat(game, from);
  killSeat(game, to);
  answer.bounce = to === mayor ? null : to;
  log(game, `${seatName(game, to)} died instead of ${seatName(game, from)}.`);
}

export const attackOf = (game: Game, step: Step, answer: Answer): Attack | null =>
  step.role === 'imp' && step.seats[0] && answer.targets[0]
    ? resolveAttack(game, step.seats[0], answer.targets[0])
    : null;

/** Switches that would change this reading, so the storyteller only sees the ones that matter. */
export function relevantRegisters(game: Game, step: Step, answer: Answer): Array<'recluse' | 'spy'> {
  if (!answer.truthful || !step.role) return [];
  const active = players(game).filter((s) => (s.role === 'recluse' || s.role === 'spy') && !isPoisoned(s));
  return active
    .filter((seat) => {
      const which = seat.role as 'recluse' | 'spy';
      const flip = { ...answer.registers, [which]: !answer.registers[which] };
      switch (step.role) {
        case 'chef':
          return chefCount(game, flip) !== chefCount(game, answer.registers);
        case 'empath':
          return empathCount(game, step.seats[0]!, flip) !== empathCount(game, step.seats[0]!, answer.registers);
        case 'fortuneteller':
          return answer.targets.length === 2 && demonAmong(game, answer.targets, flip) !== demonAmong(game, answer.targets, answer.registers);
        case 'undertaker':
        case 'ravenkeeper':
          return answer.targets.includes(seat.id);
        default:
          return false;
      }
    })
    .map((seat) => seat.role as 'recluse' | 'spy');
}

/** What is actually true, for the storyteller's eyes when they are about to give something else. */
export function truthLine(game: Game, step: Step, answer: Answer): string | null {
  const name = (id: string) => seatName(game, id);
  switch (step.role) {
    case 'washerwoman':
    case 'librarian':
    case 'investigator': {
      if (answer.none) {
        const real = players(game).filter((s) => s.role !== null && teamOf(s.role) === PAIRS[step.role!]);
        return real.length === 0
          ? 'There really are none in play.'
          : `In play: ${real.map((s) => `${name(s.id)} is the ${roleName(s.role!)}`).join(', ')}.`;
      }
      const shown = answer.targets.map((id) => seatById(game, id)).filter((s): s is Seat => s !== undefined);
      const line = `${shown.map((s) => `${name(s.id)} is the ${s.role ? roleName(s.role) : 'unknown'}`).join(', ')}.`;
      // Without this, a true reading that names a character nobody holds looks like a mistake.
      const stand = step.role === 'investigator' ? 'recluse' : 'spy';
      const passing = answer.truthful && answer.role && !shown.some((s) => s.role === answer.role) && shown.some((s) => s.role === stand);
      return passing ? `${line} The ${roleName(stand)} is passing as the ${roleName(answer.role!)}.` : line;
    }
    case 'chef':
      return `True count: ${chefCount(game, answer.registers)}.`;
    case 'empath':
      return `True count: ${empathCount(game, step.seats[0]!, answer.registers)}.`;
    case 'fortuneteller':
      if (answer.targets.length < 2) return null;
      return `True answer: ${demonAmong(game, answer.targets, answer.registers) ? 'yes' : 'no'}.`;
    case 'undertaker':
    case 'ravenkeeper': {
      const seat = seatById(game, answer.targets[0]);
      return seat?.role ? `${name(seat.id)} is the ${roleName(seat.role)}.` : null;
    }
    default:
      return null;
  }
}

/** Shown in seat order, so the real match is never always on the same side. */
const inSeatOrder = (game: Game, ids: readonly string[]): string[] =>
  game.seats.filter((s) => ids.includes(s.id)).map((s) => s.id);

/** What the woken player should see, one card at a time. */
export function cardsFor(game: Game, step: Step, answer: Answer | undefined): ShowCard[] {
  if (step.type === 'character') {
    const seat = seatById(game, step.seats[0]);
    const role = seat ? actingRole(seat) : null;
    return role ? [{ kind: 'role', lead: 'You are the', role, own: true }] : [];
  }
  if (step.type === 'minions') {
    const demons = players(game).filter((s) => s.role === 'imp');
    const cards: ShowCard[] = [{ kind: 'seats', lead: 'This is the Demon', seats: demons.map((s) => s.id) }];
    if (step.seats.length > 1) cards.push({ kind: 'seats', lead: 'These are the Minions', seats: inSeatOrder(game, step.seats) });
    return cards;
  }
  if (step.type === 'demon') {
    const minions = players(game).filter((s) => s.role !== null && teamOf(s.role) === 'minion');
    return [
      {
        kind: 'seats',
        lead: minions.length === 1 ? 'This is your Minion' : 'These are your Minions',
        seats: minions.map((s) => s.id),
      },
      { kind: 'roles', lead: 'These characters are not in play', roles: [...game.bluffs] },
    ];
  }
  if (step.type === 'become') return [{ kind: 'role', lead: 'You are now the', role: 'imp', own: true }];
  if (step.type !== 'role' || !step.role) return [];

  const choice = choiceOf(step);
  const cards: ShowCard[] = [];
  if (choice)
    cards.push({ kind: 'choose', lead: choice.lead, count: choice.count, blocked: choice.notSelf ? [...step.seats] : [] });
  if (!answer) return cards;

  switch (step.role) {
    case 'washerwoman':
    case 'librarian':
    case 'investigator':
      if (answer.none) cards.push({ kind: 'number', n: 0, note: 'There are no Outsiders in play' });
      else if (answer.role)
        cards.push({ kind: 'seats', lead: 'One of these two is the', role: answer.role, seats: inSeatOrder(game, answer.targets) });
      break;
    case 'chef':
      if (answer.number !== null)
        cards.push({ kind: 'number', n: answer.number, note: answer.number === 1 ? 'pair of evil neighbors' : 'pairs of evil neighbors' });
      break;
    case 'empath':
      if (answer.number !== null)
        cards.push({ kind: 'number', n: answer.number, note: `of your two living neighbors ${answer.number === 1 ? 'is' : 'are'} evil` });
      break;
    case 'fortuneteller':
      if (answer.yes !== null)
        cards.push({ kind: 'yesno', yes: answer.yes, note: 'Is one of them the Demon?', seats: inSeatOrder(game, answer.targets) });
      break;
    case 'undertaker':
    case 'ravenkeeper':
      if (answer.role && answer.targets[0])
        cards.push({
          kind: 'role',
          lead: `${seatName(game, answer.targets[0])} ${step.role === 'undertaker' ? 'was' : 'is'} the`,
          role: answer.role,
        });
      break;
    case 'spy':
      cards.push({ kind: 'grimoire' });
      break;
  }
  return cards;
}

/** A sensible random choice for an undecided player: living players other than themselves. */
export function randomTargets(game: Game, step: Step, rng: Rng): string[] {
  const choice = choiceOf(step);
  if (!choice) return [];
  const options = alivePlayers(game)
    .filter((s) => !step.seats.includes(s.id))
    .map((s) => s.id);
  const out: string[] = [];
  while (out.length < choice.count && options.length > 0) {
    const id = pick(options, rng)!;
    options.splice(options.indexOf(id), 1);
    out.push(id);
  }
  return out;
}

/** Whether the storyteller still has to do something before moving on. */
export function isWaiting(step: Step, answer: Answer | undefined): boolean {
  const choice = choiceOf(step);
  return choice !== null && (answer?.targets.length ?? 0) < choice.count;
}

/** Applies a finished step: tokens, deaths, role changes and the private log. */
export function commitStep(game: Game, step: Step): void {
  if (game.night.done.includes(step.key)) return;
  game.night.done.push(step.key);
  const answer = game.night.answers[step.key];
  const who = step.seats.map((id) => seatName(game, id)).join(', ');
  const self = step.seats[0];

  if (step.type === 'character') {
    const seat = seatById(game, self);
    if (seat) seat.told = actingRole(seat);
    return;
  }
  if (step.type === 'minions') {
    log(game, `Minions (${who}) met the Demon.`);
    return;
  }
  if (step.type === 'demon') {
    log(game, `${who} was shown the Minions, and ${game.bluffs.map(roleName).join(', ')} as not in play.`);
    return;
  }
  if (step.type === 'become') {
    if (game.pendingDemon === self) game.pendingDemon = null;
    const seat = seatById(game, self);
    if (seat) seat.told = 'imp';
    log(game, `${who} was told they are now the Imp.`);
    return;
  }
  if (step.type !== 'role' || !step.role || !answer || !self) return;

  const names = answer.targets.map((id) => seatName(game, id));
  const quality = step.impaired ? (seatById(game, self)?.role === 'drunk' ? ' (drunk)' : ' (poisoned)') : '';
  const actor = `${who}, ${roleName(step.role)}${quality},`;

  switch (step.role) {
    case 'poisoner':
      clearTokens(game, (t) => t.kind === 'poisoned');
      if (answer.targets[0]) {
        placeToken(game, answer.targets[0], 'poisoned', 'poisoner', { void: step.impaired });
        log(game, `${actor} poisoned ${names[0]}.`);
      }
      break;
    case 'monk':
      if (answer.targets[0]) {
        placeToken(game, answer.targets[0], 'protected', 'monk', { void: step.impaired });
        log(game, `${actor} protected ${names[0]}.`);
      }
      break;
    case 'butler':
      clearTokens(game, (t) => t.kind === 'master');
      if (answer.targets[0]) {
        placeToken(game, answer.targets[0], 'master', 'butler', { void: step.impaired });
        log(game, `${actor} chose ${names[0]} as master.`);
      }
      break;
    case 'imp':
      commitAttack(game, step, answer, actor);
      break;
    case 'washerwoman':
    case 'librarian':
    case 'investigator': {
      if (answer.none || !answer.role) {
        log(game, `${actor} learned there are no Outsiders.`);
        break;
      }
      // The match is whoever really holds the character, or the first pick when the Spy or the Recluse stood in for it.
      const match =
        answer.targets.find((id) => seatById(game, id)?.role === answer.role) ?? (answer.truthful ? answer.targets[0] : undefined);
      for (const id of answer.targets) placeToken(game, id, id === match ? PAIRS[step.role]! : 'wrong', step.role);
      log(game, `${actor} saw ${roleName(answer.role)}: ${names.join(' or ')}.`);
      break;
    }
    case 'chef':
    case 'empath':
      log(game, `${actor} learned ${answer.number}.`);
      break;
    case 'fortuneteller':
      if (answer.yes !== null) log(game, `${actor} chose ${names.join(' and ')}: ${answer.yes ? 'yes' : 'no'}.`);
      break;
    case 'undertaker':
    case 'ravenkeeper':
      if (answer.role) log(game, `${actor} saw ${names[0]} as the ${roleName(answer.role)}.`);
      break;
    case 'spy':
      log(game, `${actor} looked at the Grimoire.`);
      break;
  }
}

function commitAttack(game: Game, step: Step, answer: Answer, actor: string): void {
  const target = answer.targets[0];
  const attack = attackOf(game, step, answer);
  if (!target || !attack) {
    log(game, `${actor} chose nobody.`);
    return;
  }
  const name = seatName(game, target);
  switch (attack.kind) {
    case 'none': {
      const why = {
        impaired: 'the Imp was poisoned',
        dead: 'they were already dead',
        protected: 'the Monk protected them',
        soldier: 'they are the Soldier',
      }[attack.why];
      log(game, `${actor} attacked ${name}. Nobody died: ${why}.`);
      return;
    }
    case 'dies':
      log(game, `${actor} killed ${name}.`);
      killSeat(game, target);
      return;
    case 'mayor':
      log(game, answer.bounce ? `${actor} attacked the Mayor, ${name}. ${seatName(game, answer.bounce)} died instead.` : `${actor} killed ${name}.`);
      killSeat(game, answer.bounce ?? target);
      return;
    case 'passes':
      log(game, `${actor} chose themselves.`);
      passDemon(game, target, answer.heir);
      return;
  }
}

