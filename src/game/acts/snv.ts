import { gain, placeToken } from '../effects';
import { deadPlayers, dreamOf, evilDead, falseNumber, falseSuspects, farthest, mayMisregister, nearestMinion, trueSuspects } from '../readings';
import { isDemon, roleName, roleOf } from '../roles';
import { disguiseOf, gainOf, inSeatOrder, isGood, players, seatById, seatName } from '../seating';
import { pickHerring } from '../setup';
import type { RoleId, Seat } from '../types';
import { and, type Act, type Outcome, type Turn } from './act';
import { aboutThem, learnsNothing, matters, passing, pointAtOther } from './tb';

/** Sects & Violets, as far as it is here. The Artist, the Savant and the Klutz do everything by day: see `day.ts`. */

const clockReading: NonNullable<Act['reading']> = ({ game }, registers) => nearestMinion(game, registers)?.steps;
const graveReading: NonNullable<Act['reading']> = ({ game }, registers) => evilDead(game, registers).length;

/** Somebody who can look at players from tonight on needs a red herring, if the Fortune Teller has not brought one. */
const lacksHerring = ({ game, step, answer }: Turn): boolean =>
  answer.role === 'fortuneteller' && !answer.pass && !step.impaired && !players(game).some((s) => s.tokens.some((t) => t.kind === 'herring'));

export const SNV_ACTS: Partial<Record<RoleId, Act>> = {
  clockmaker: {
    informs: true,
    least: 1,
    most: farthest,
    reading: clockReading,
    fill: ({ game, answer }, _, rng) => {
      // Without a Minion there is nothing to count to.
      const truth = nearestMinion(game, answer.registers)?.steps ?? 0;
      return { ...answer, number: answer.truthful ? truth : falseNumber(truth, farthest(game), rng, 1) };
    },
    cards: ({ answer }) => (answer.number === null ? [] : [{ kind: 'number', n: answer.number, note: `${answer.number === 1 ? 'step' : 'steps'} from the Demon to the nearest Minion` }]),
    commit: ({ answer }, say) => say(`learned ${answer.number}.`),
    skipped: (who) => `${who} learns nothing tonight.`,
    recap: ({ answer }) => `They were shown ${answer.number}.`,
    why: (turn) => {
      const { game, answer } = turn;
      const near = nearestMinion(game, answer.registers);
      if (!near) return answer.number === 0 ? { right: true, text: 'There is no Minion in this game.' } : { right: false, text: 'Really, there is no Minion in this game.' };
      const { demon, minion, steps } = near;
      if (answer.number !== steps) return { right: false, text: `The true number is ${steps}.` };
      const [from, to] = [demon, minion].map((s) => `${seatName(game, s.id)}, the ${roleName(s.role!)}`);
      const way = `From ${from}, to ${to}, it is ${steps === 1 ? 'one step' : `${steps} steps`}.`;
      return { right: true, text: way + passing(turn, matters(turn, clockReading)) };
    },
  },

  sage: {
    informs: true,
    dead: true,
    due: (game, seat) => game.night.byDemon?.includes(seat.id) ?? false,
    asleep: () => 'Only if the Demon kills them',
    fill: ({ game, self, answer }, _, rng) => ({ ...answer, targets: answer.truthful ? trueSuspects(game, self.id, answer.registers, rng) : falseSuspects(game, self.id, rng) }),
    cards: ({ game, answer }) => (answer.targets.length === 2 ? [{ kind: 'seats', lead: 'One of these two is the Demon', seats: inSeatOrder(game, answer.targets) }] : []),
    commit: ({ game, answer }, say) => say(answer.targets.length === 2 ? `learned that the Demon is ${either(answer.targets.map((id) => seatName(game, id)))}.` : 'learned nothing.'),
    wake: (who) => `The Demon has killed ${who}. Wake them.`,
    ask: 'Show them these two players.',
    skipped: (who) => `${who} learns nothing tonight.`,
    recap: ({ game, answer }) => `They were shown ${either(answer.targets.map((id) => seatName(game, id)))}.`,
    why: ({ game, answer }) => {
      const shown = answer.targets.map((id) => seatById(game, id)).filter((s): s is Seat => s !== undefined);
      if (shown.length < 2) return null;
      const isWho = (seat: Seat) => `${seatName(game, seat.id)} is the ${seat.role ? roleName(seat.role) : ''}`;
      const real = shown.find((s) => isDemon(s.role));
      const match = real ?? (answer.truthful ? shown.find((s) => mayMisregister(game, s, 'recluse')) : undefined);
      if (!match) return { right: false, text: `Neither of them is the Demon. Really, ${and(shown.map(isWho))}.` };
      const other = shown.find((s) => s.id !== match.id)!;
      return { right: true, text: `${isWho(match)}${real ? '' : ', and passes for the Demon here'}. ${seatName(game, other.id)}, the ${other.role ? roleName(other.role) : ''}, is only there to confuse.` };
    },
  },

  dreamer: {
    informs: true,
    choice: pointAtOther('Choose a player to learn about'),
    ask: 'They point at a player, but not at themselves.',
    reading: aboutThem,
    fill: ({ game, answer }, enabled, rng) => {
      const roles = answer.targets[0] ? dreamOf(game, answer.targets[0], answer.registers, answer.truthful, enabled, rng) : null;
      const { roles: _, ...rest } = answer;
      return roles ? { ...rest, roles } : rest;
    },
    // The good one always comes first, whichever is right.
    cards: ({ game, answer }) => (answer.roles && answer.targets[0] ? [{ kind: 'roles', lead: `${seatName(game, answer.targets[0])} is one of these two`, roles: answer.roles }] : []),
    commit: ({ game, answer }, say) => {
      if (answer.roles && answer.targets[0]) say(`learned that ${seatName(game, answer.targets[0])} is ${either(answer.roles.map(theRole))}.`);
    },
    tell: (who) => `Now show ${who} these two characters.`,
    skipped: learnsNothing,
    recap: ({ answer }, chosen) => `${chosen}: they were shown ${and((answer.roles ?? []).map(theRole))}.`,
    why: ({ game, answer }) => {
      const seat = seatById(game, answer.targets[0]);
      if (!seat?.role || !answer.roles) return null;
      const isWho = `${seatName(game, seat.id)} is the ${roleName(seat.role)}`;
      const other = answer.roles.find((id) => id !== seat.role);
      if (answer.roles.includes(seat.role)) return { right: true, text: `${isWho}. The ${other ? roleName(other) : ''} is only there to confuse.` };
      const as = disguiseOf(game, seat);
      if (!answer.truthful || !as || !answer.registers[as]) return { right: false, text: `Neither of them is right. Really, ${isWho}.` };
      return { right: true, text: `${isWho}, and passes for the ${roleName(answer.roles[as === 'spy' ? 0 : 1]!)} here.` };
    },
  },

  oracle: {
    informs: true,
    most: (game) => deadPlayers(game).length,
    reading: graveReading,
    fill: ({ game, answer }, _, rng) => {
      const [truth, dead] = [evilDead(game, answer.registers).length, deadPlayers(game).length];
      // As long as nobody is dead, any other number would say that something is wrong.
      return { ...answer, number: answer.truthful || dead === 0 ? truth : falseNumber(truth, dead, rng) };
    },
    cards: ({ answer }) => (answer.number === null ? [] : [{ kind: 'number', n: answer.number, note: `of the dead players ${answer.number === 1 ? 'is' : 'are'} evil` }]),
    commit: ({ answer }, say) => say(`learned ${answer.number}.`),
    skipped: learnsNothing,
    recap: ({ answer }) => `They were shown ${answer.number}.`,
    why: (turn) => {
      const { game, answer } = turn;
      const evil = evilDead(game, answer.registers);
      if (answer.number !== evil.length) return { right: false, text: `The true number is ${evil.length}.` };
      const dead = deadPlayers(game).length;
      const text = dead === 0 ? 'Nobody is dead.' : evil.length === 0 ? (dead === 1 ? 'The dead player is good.' : 'None of the dead players is evil.') : `Dead and evil: ${and(evil.map((s) => seatName(game, s.id)))}.`;
      return { right: true, text: text + passing(turn, matters(turn, graveReading)) };
    },
  },

  /** Chooses an ability once, and has it from then on. Whoever is the real one is drunk for that long. */
  philosopher: {
    due: (_, seat) => gainOf(seat) === undefined,
    asleep: (_, seat) => (gainOf(seat) ? 'Has chosen an ability' : null),
    choice: () => ({ count: 0, lead: '', blocked: [], guess: 'Choose a good character', good: true, optional: true }),
    ask: 'They point at a good character, or shake their head to wait.',
    tap: 'Show them this phone, and they tap a good character, or “Not tonight”.',
    decision: (turn) => (lacksHerring(turn) ? { label: 'Who is the red herring', options: players(turn.game).filter(isGood).map((s) => s.id) } : null),
    fill: (turn, _, rng) => ({ ...turn.answer, pick: lacksHerring(turn) ? (turn.answer.pick ?? pickHerring(turn.game, rng)) : null }),
    outcome: ({ game, step, who, answer }) => {
      if (answer.pass) return [{ text: 'They keep their ability for later.' }];
      if (!answer.role) return [];
      const the = `the ${roleName(answer.role)}`;
      if (step.impaired) return [{ text: 'They gain nothing, because their ability does not work. It is used up all the same.' }, { text: `Do not let them notice. From now on, act as if they could do what ${the} does.` }];
      const real = players(game).find((s) => s.role === answer.role);
      const now = game.cycle > 1 && roleOf(answer.role).wakes === 'first' ? ' This is their first night with it, so they are woken for it tonight.' : '';
      const lines: Outcome[] = [{ who, text: `has the ability of ${the} from now on.${now}` }];
      if (real) lines.push({ who: seatName(game, real.id), text: `is ${the}, and is drunk for as long as ${who} is alive, sober and healthy. Do not tell them.` });
      return lines;
    },
    commit: ({ game, step, self, answer }, say) => {
      if (answer.pass || !answer.role) return say('waited.');
      const real = players(game).find((s) => s.role === answer.role);
      gain(game, self.id, answer.role, step.impaired);
      if (answer.pick) placeToken(game, answer.pick, 'herring', 'fortuneteller');
      say(`chose the ability of the ${roleName(answer.role)}.${step.impaired ? ' It had no effect.' : real ? ` ${seatName(game, real.id)} is drunk.` : ''}`);
    },
    skipped: (who) => `${who} keeps their ability for another night.`,
    recap: ({ answer }) => (answer.pass || !answer.role ? 'They waited.' : `They chose the ability of the ${roleName(answer.role)}.`),
  },
};

const theRole = (id: RoleId): string => `the ${roleName(id)}`;
const either = (names: readonly string[]): string => names.join(' or ');
