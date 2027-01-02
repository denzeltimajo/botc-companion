import { placeToken } from '../effects';
import { PAIRS, chefCeiling, chefCount, chefPairs, demonAmong, empathCount, falseNumber, falsePair, falseRole, shownRole, truePair } from '../readings';
import { isDemon, roleName, teamOf } from '../roles';
import { disguiseOf, inSeatOrder, isEvil, livingNeighbors, players, seatById, seatName } from '../seating';
import type { Game, PairRole, RoleId, Seat } from '../types';
import { and, namesOf, type Act, type Choice, type Reason, type Step, type Turn } from './act';
import { attack } from './demons';

/** Trouble Brewing. */

const point = (count: Choice['count'], lead: string) => (): Choice => ({ count, lead, blocked: [] });
export const pointAtOther = (lead: string) => (_: Game, step: Step): Choice => ({ count: 1, lead, blocked: [...step.seats] });
export const learnsNothing = (who: string): string => `${who} learns nothing tonight.`;

const held = (seat: Seat): string => (seat.role ? roleName(seat.role) : 'nobody yet');

/** The Recluse or the Spy, if this answer is only right because of what they pass for. */
export const passing = ({ game, answer }: Turn, seats: readonly Seat[]): string =>
  seats
    .map((s) => ({ s, as: disguiseOf(game, s) }))
    .filter(({ as }) => as && answer.registers[as])
    .map(({ s, as }) => ` ${seatName(game, s.id)} is the ${held(s)}, and passes for ${as === 'spy' ? 'good' : 'evil'} here.`)
    .join('');

/** Those whose switch would change this. */
export function matters(turn: Turn, reading: NonNullable<Act['reading']>): Seat[] {
  const { registers } = turn.answer;
  return players(turn.game).filter((s) => {
    const as = disguiseOf(turn.game, s);
    return as !== null && reading(turn, { ...registers, [as]: !registers[as] }) !== reading(turn, registers);
  });
}

// Shown two players on the first night -------------------------------------------------------------

const pair = (role: PairRole): Act => ({
  informs: true,
  fill: ({ game, self, answer }, enabled, rng) => {
    const reading = answer.truthful ? truePair(game, self.id, PAIRS[role], answer.registers, enabled, rng) : falsePair(game, self.id, PAIRS[role], role, enabled, rng);
    return { ...answer, role: reading.role, targets: reading.targets, none: reading.none };
  },
  cards: ({ game, answer }) =>
    answer.none
      ? [{ kind: 'number', n: 0, note: 'There are no Outsiders in play' }]
      : answer.role
        ? [{ kind: 'seats', lead: 'One of these two is the', role: answer.role, seats: inSeatOrder(game, answer.targets) }]
        : [],
  commit: ({ game, answer }, say) => {
    if (answer.none || !answer.role) return say('learned there are no Outsiders.');
    // The match is whoever really holds the character, or the first pick when the Spy or the Recluse stood in for it.
    const match = answer.targets.find((id) => seatById(game, id)?.role === answer.role) ?? (answer.truthful ? answer.targets[0] : undefined);
    for (const id of answer.targets) placeToken(game, id, id === match ? PAIRS[role] : 'wrong', role);
    say(`saw ${roleName(answer.role)}: ${answer.targets.map((id) => seatName(game, id)).join(' or ')}.`);
  },
  skipped: learnsNothing,
  recap: ({ game, answer }) =>
    answer.none
      ? 'They were shown that there are no Outsiders.'
      : `They were shown the ${answer.role ? roleName(answer.role) : ''}: ${answer.targets.map((id) => seatName(game, id)).join(' or ')}.`,
  why: ({ game, answer }) => {
    const name = (seat: Seat) => seatName(game, seat.id);
    const isWho = (seat: Seat) => `${name(seat)} is the ${held(seat)}`;
    if (answer.none) {
      const real = players(game).filter((s) => s.role !== null && teamOf(s.role) === PAIRS[role]);
      return real.length === 0 ? { right: true, text: 'There are no Outsiders in this game.' } : { right: false, text: `Really, ${and(real.map(isWho))}.` };
    }
    const shown = answer.targets.map((id) => seatById(game, id)).filter((s): s is Seat => s !== undefined);
    if (!answer.role || shown.length < 2) return null;
    const real = shown.find((s) => s.role === answer.role);
    // Without this, a true reading that names a character nobody holds looks like a mistake.
    const stand = answer.truthful ? shown.find((s) => disguiseOf(game, s) === (role === 'investigator' ? 'recluse' : 'spy')) : undefined;
    const match = real ?? stand;
    if (!match) return { right: false, text: `Really, ${and(shown.map(isWho))}.` };
    const other = shown.find((s) => s.id !== match.id)!;
    return {
      right: true,
      text: `${isWho(match)}${real ? '' : `, and passes for the ${roleName(answer.role)} here`}. ${name(other)}, the ${held(other)}, is only there to confuse.`,
    };
  },
});

// Shown somebody's character ------------------------------------------------------------------------

const isShown = (verb: 'was' | 'is') => (turn: Turn): Reason | null => {
  const { game, answer } = turn;
  const seat = seatById(game, answer.targets[0]);
  if (!seat?.role || !answer.role) return null;
  const name = seatName(game, seat.id);
  if (answer.role === seat.role) return { right: true, text: `${name} ${verb} the ${held(seat)}.` };
  const as = disguiseOf(game, seat);
  return answer.truthful && as && answer.registers[as]
    ? { right: true, text: `${name} ${verb} the ${held(seat)}, and passes for the ${roleName(answer.role)} here.` }
    : { right: false, text: `Really, ${name} ${verb} the ${held(seat)}.` };
};

/** Whether the switch of a Recluse or a Spy has anything to do with who is shown. */
export const aboutThem: NonNullable<Act['reading']> = ({ game, answer }, registers) =>
  answer.targets.map((id) => seatById(game, id)).map((s) => (s ? disguiseOf(game, s) : null)).map((as) => as && registers[as]).join();

const characterCard = (verb: 'was' | 'is'): NonNullable<Act['cards']> => ({ game, answer }) =>
  answer.role && answer.targets[0] ? [{ kind: 'role', lead: `${seatName(game, answer.targets[0])} ${verb} the`, role: answer.role }] : [];

/** Who was executed today and died of it. */
export function executedToday(game: Game): Seat | undefined {
  const execution = game.day.execution;
  return execution?.died ? seatById(game, execution.seat) : undefined;
}

const chefReading: NonNullable<Act['reading']> = ({ game }, registers) => chefCount(game, registers);
const empathReading: NonNullable<Act['reading']> = ({ game, self }, registers) => empathCount(game, self.id, registers);
const tellerReading: NonNullable<Act['reading']> = ({ game, answer }, registers) => answer.targets.length === 2 && demonAmong(game, answer.targets, registers);

export const TB_ACTS: Partial<Record<RoleId, Act>> = {
  washerwoman: pair('washerwoman'),
  librarian: pair('librarian'),
  investigator: pair('investigator'),

  chef: {
    informs: true,
    most: 3,
    reading: chefReading,
    fill: ({ game, answer }, _, rng) => {
      const truth = chefCount(game, answer.registers);
      return { ...answer, number: answer.truthful ? truth : falseNumber(truth, chefCeiling(game), rng) };
    },
    cards: ({ answer }) => (answer.number === null ? [] : [{ kind: 'number', n: answer.number, note: answer.number === 1 ? 'pair of evil neighbors' : 'pairs of evil neighbors' }]),
    commit: ({ answer }, say) => say(`learned ${answer.number}.`),
    skipped: learnsNothing,
    recap: ({ answer }) => `They were shown ${answer.number}.`,
    why: (turn) => {
      const { game, answer } = turn;
      const pairs = chefPairs(game, answer.registers);
      if (answer.number !== pairs.length) return { right: false, text: `The true number is ${pairs.length}.` };
      const text = pairs.length === 0 ? 'No two evil players sit next to each other.' : `Evil neighbors: ${pairs.map((two) => and(two.map((s) => seatName(game, s.id)))).join(', ')}.`;
      return { right: true, text: text + passing(turn, matters(turn, chefReading)) };
    },
  },

  empath: {
    informs: true,
    most: 2,
    reading: empathReading,
    fill: ({ game, self, answer }, _, rng) => {
      const truth = empathCount(game, self.id, answer.registers);
      return { ...answer, number: answer.truthful ? truth : falseNumber(truth, 2, rng) };
    },
    cards: ({ answer }) => (answer.number === null ? [] : [{ kind: 'number', n: answer.number, note: `of your two living neighbors ${answer.number === 1 ? 'is' : 'are'} evil` }]),
    commit: ({ answer }, say) => say(`learned ${answer.number}.`),
    skipped: learnsNothing,
    recap: ({ answer }) => `They were shown ${answer.number}.`,
    why: (turn) => {
      const { game, self, answer } = turn;
      const truth = empathCount(game, self.id, answer.registers);
      if (answer.number !== truth) return { right: false, text: `The true number is ${truth}.` };
      const around = livingNeighbors(game, self.id);
      const sides = and(around.map((s) => `${seatName(game, s.id)}, who is ${isEvil(s) ? 'evil' : 'good'}`)).replace(/ and /, ', and ');
      return { right: true, text: `Their living ${around.length === 1 ? 'neighbor is' : 'neighbors are'} ${sides}.${passing(turn, matters(turn, empathReading))}` };
    },
  },

  fortuneteller: {
    informs: true,
    choice: point(2, 'Choose two players'),
    reading: tellerReading,
    fill: ({ game, answer }) => {
      if (answer.targets.length < 2) return { ...answer, yes: null };
      const truth = demonAmong(game, answer.targets, answer.registers);
      return { ...answer, yes: answer.truthful ? truth : !truth };
    },
    cards: ({ game, answer }) => (answer.yes === null ? [] : [{ kind: 'yesno', yes: answer.yes, note: 'Is one of them the Demon?', seats: inSeatOrder(game, answer.targets) }]),
    commit: ({ game, answer }, say) => {
      if (answer.yes !== null) say(`chose ${namesOf(game, answer.targets)}: ${answer.yes ? 'yes' : 'no'}.`);
    },
    ask: 'They point at two players.',
    skipped: learnsNothing,
    recap: ({ answer }, chosen) => `${chosen}: ${answer.yes ? 'yes' : 'no'}.`,
    why: ({ game, answer }) => {
      if (answer.targets.length < 2 || answer.yes === null) return null;
      const yes = demonAmong(game, answer.targets, answer.registers);
      const chosen = answer.targets.map((id) => seatById(game, id)!);
      const name = (seat: Seat) => seatName(game, seat.id);
      const demon = chosen.find((s) => isDemon(s.role));
      const herring = chosen.find((s) => s.tokens.some((t) => t.kind === 'herring'));
      const recluse = chosen.find((s) => disguiseOf(game, s) === 'recluse');
      const why = !yes
        ? 'Neither of them is the Demon.'
        : demon
          ? `${name(demon)} is the Demon.`
          : herring
            ? `${name(herring)} is the red herring, who always looks like the Demon to them.`
            : `${recluse ? `${name(recluse)} is the ${held(recluse)}` : 'One of them is the Recluse'}, and passes for the Demon here.`;
      return answer.yes === yes ? { right: true, text: why } : { right: false, text: `The true answer is ${yes ? 'yes' : 'no'}. ${why}` };
    },
  },

  undertaker: {
    informs: true,
    due: (game) => executedToday(game) !== undefined,
    asleep: (game) => (executedToday(game) ? null : 'Sleeps, because nobody was executed'),
    reading: aboutThem,
    fill: ({ game, answer }, enabled, rng) => {
      const executed = executedToday(game);
      if (!executed) return answer;
      const role = answer.truthful ? shownRole(game, executed.id, answer.registers, enabled, rng) : falseRole(executed.role, 'undertaker', enabled, rng);
      return { ...answer, targets: [executed.id], role };
    },
    cards: characterCard('was'),
    commit: ({ game, answer }, say) => {
      if (answer.role) say(`saw ${seatName(game, answer.targets[0])} as the ${roleName(answer.role)}.`);
    },
    skipped: learnsNothing,
    recap: ({ answer }) => `They were shown the ${answer.role ? roleName(answer.role) : ''}.`,
    why: isShown('was'),
  },

  monk: {
    choice: pointAtOther('Choose a player to protect'),
    commit: ({ game, step, self, answer }, say) => {
      if (!answer.targets[0]) return;
      placeToken(game, answer.targets[0], 'protected', 'monk', { void: step.impaired, by: self.id });
      say(`protected ${namesOf(game, answer.targets)}.`);
    },
    ask: 'They point at a player to protect, but not at themselves.',
    effect: ({ game, answer }, weak) => {
      const name = namesOf(game, answer.targets);
      return weak ? `${weak}, so ${name} is not protected.` : `The Demon cannot kill ${name} tonight.`;
    },
    skipped: () => 'Nobody is protected tonight.',
  },

  ravenkeeper: {
    informs: true,
    dead: true,
    due: (game, seat) => game.night.deaths.includes(seat.id),
    asleep: () => 'Only if they die tonight',
    choice: point(1, 'Choose a player to learn about'),
    reading: aboutThem,
    fill: ({ game, answer }, enabled, rng) => {
      const target = seatById(game, answer.targets[0]);
      if (!target) return { ...answer, role: null };
      return { ...answer, role: answer.truthful ? shownRole(game, target.id, answer.registers, enabled, rng) : falseRole(target.role, 'ravenkeeper', enabled, rng) };
    },
    cards: characterCard('is'),
    commit: ({ game, answer }, say) => {
      if (answer.role) say(`saw ${seatName(game, answer.targets[0])} as the ${roleName(answer.role)}.`);
    },
    wake: (who) => `${who} died tonight. Wake them.`,
    ask: 'They point at a player.',
    tell: (who) => `Now show ${who} which character that is.`,
    skipped: learnsNothing,
    recap: ({ answer }, chosen) => `${chosen}: they were shown the ${answer.role ? roleName(answer.role) : ''}.`,
    why: isShown('is'),
  },

  butler: {
    choice: pointAtOther('Choose your master'),
    commit: ({ game, step, self, answer }, say) => {
      // Not the master of somebody else: with a Philosopher there can be two Butlers.
      for (const seat of game.seats) seat.tokens = seat.tokens.filter((t) => t.kind !== 'master' || (t.by !== undefined && t.by !== self.id));
      if (!answer.targets[0]) return;
      placeToken(game, answer.targets[0], 'master', 'butler', { void: step.impaired, by: self.id });
      say(`chose ${namesOf(game, answer.targets)} as master.`);
    },
    ask: 'They point at a master, but not at themselves.',
    effect: ({ game, who, answer }, weak) => {
      const name = namesOf(game, answer.targets);
      return weak ? `${weak}, so they may vote as they like tomorrow.` : `Tomorrow, ${who} may only vote when ${name} does.`;
    },
    skipped: (who) => `${who} has no master tomorrow.`,
  },

  poisoner: {
    choice: point(1, 'Choose a player to poison'),
    commit: ({ game, step, self, answer }, say) => {
      for (const seat of game.seats) seat.tokens = seat.tokens.filter((t) => !(t.kind === 'poisoned' && t.source === 'poisoner'));
      if (!answer.targets[0]) return;
      placeToken(game, answer.targets[0], 'poisoned', 'poisoner', { void: step.impaired, by: self.id });
      say(`poisoned ${namesOf(game, answer.targets)}.`);
    },
    ask: 'They point at a player to poison.',
    effect: ({ game, answer }, weak) => {
      const name = namesOf(game, answer.targets);
      return weak ? `${weak}, so nothing happens to ${name}.` : `${name} is poisoned until tomorrow night. Their ability does not work, and what they learn may be false.`;
    },
    skipped: () => 'Nobody is poisoned tonight.',
  },

  spy: {
    cards: () => [{ kind: 'grimoire' }],
    commit: (_, say) => say('looked at the Grimoire.'),
    ask: 'They may look at the Grimoire for as long as they like.',
    skipped: (who) => `${who} does not see the Grimoire tonight.`,
    recap: () => 'They have seen the Grimoire.',
  },

  imp: attack({ choice: point(1, 'Choose a player to kill'), ask: 'They point at a player to kill.' }),
};
