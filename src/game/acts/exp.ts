import { placeToken } from '../effects';
import { roleName } from '../roles';
import { can, disguiseOf, isEvil, seatById, seatName } from '../seating';
import type { Game, Registers, RoleId, Seat } from '../types';
import type { Act, Step, Turn } from './act';

/** Characters from other scripts. The Boffin and the Marionette have no turn of their own: see `night.ts`. */

/** A Recluse may pass for evil here, which is the only way an Ogre hears about it. */
const passes = (game: Game, friend: Seat, registers: Registers): boolean => disguiseOf(game, friend) === 'recluse' && registers.recluse;

/** What choosing them does to the Ogre. Somebody who only believes they are the Ogre changes nothing, and neither does a Philosopher without a working ability. */
function sideWith({ game, self, answer }: Turn): { friend: Seat; evil: boolean; told: boolean } | null {
  const friend = seatById(game, answer.targets[0]);
  if (!friend || (self.role !== 'ogre' && !can(game, self, 'ogre'))) return null;
  const told = passes(game, friend, answer.registers);
  return { friend, evil: told || isEvil(friend), told };
}

export const EXP_ACTS: Partial<Record<RoleId, Act>> = {
  ogre: {
    choice: (_: Game, step: Step) => ({ count: 1, lead: 'Choose whose side you are on', blocked: [...step.seats] }),
    ask: 'They point at a player, but not at themselves.',
    // It works for an Ogre who is drunk or poisoned as well.
    fill: ({ answer }) => ({ ...answer, truthful: true }),
    reading: ({ game, answer }, registers) => {
      const friend = seatById(game, answer.targets[0]);
      return friend ? passes(game, friend, registers) : null;
    },
    cards: (turn) => (sideWith(turn)?.told ? [{ kind: 'text', lead: 'You are evil now', note: `You win with the evil team. You are still the ${roleName(turn.self.role!)}.` }] : []),
    tell: (who) => `Now show ${who} which side they are on.`,
    outcome: (turn) => {
      const { game, who, answer } = turn;
      const found = sideWith(turn);
      if (!answer.targets[0]) return [];
      if (!found) return [{ text: turn.self.role === 'philosopher' ? `Nothing happens, because the ability of ${who} does not work.` : `Nothing happens. ${who} only thinks that they are the Ogre.` }];
      const { friend, evil, told } = found;
      const name = seatName(game, friend.id);
      if (told) return [{ text: `${name} is the ${roleName(friend.role!)}, and passes for evil here.` }, { who, text: 'is evil from now on, and is told so.' }];
      return evil
        ? [{ text: `${name} is the ${friend.role ? roleName(friend.role) : ''}, and evil.` }, { who, text: 'is evil from now on. Do not tell them.' }]
        : [{ text: `${name} is the ${friend.role ? roleName(friend.role) : ''}, and good.` }, { who, text: 'stays good. Do not tell them.' }];
    },
    commit: (turn, say) => {
      const { game, self, answer } = turn;
      if (!answer.targets[0]) return say('chose nobody.');
      const found = sideWith(turn);
      if (!found) return say(`chose ${seatName(game, answer.targets[0])}. Nothing happened.`);
      const { friend, evil } = found;
      placeToken(game, friend.id, 'friend', 'ogre');
      if (evil) self.turned = 'evil';
      else delete self.turned;
      say(`chose ${seatName(game, friend.id)}, and ${evil ? 'is evil now' : 'stays good'}.`);
    },
    skipped: (who) => `${who} has not chosen anybody, and stays good.`,
  },
};
