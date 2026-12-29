import { falseNumber, falseSuspects, farthest, mayMisregister, nearestMinion, trueSuspects } from '../readings';
import { isDemon, roleName } from '../roles';
import { inSeatOrder, seatById, seatName } from '../seating';
import type { RoleId, Seat } from '../types';
import { and, type Act } from './act';
import { matters, passing } from './tb';

/** Sects & Violets, as far as it is here. The Artist and the Klutz do everything by day: see `day.ts`. */

const clockReading: NonNullable<Act['reading']> = ({ game }, registers) => nearestMinion(game, registers)?.steps;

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
};

const either = (names: readonly string[]): string => names.join(' or ');
