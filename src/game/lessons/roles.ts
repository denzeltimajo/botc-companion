import { execute } from '../day';
import { killSeat } from '../effects';
import { roleName, roleOf, teamOf, type Role } from '../roles';
import { alivePlayers } from '../seating';
import type { RoleId } from '../types';
import type { Slide } from './scene';
import { holderOf, look, loop, nameOf, point, roleAt, seatPeople, steps, still, type Cast } from './table';

/** One line for each character, as short as it can be said. */
const SHORT: Record<RoleId, string> = {
  washerwoman: 'Sees two players, one a Townsfolk',
  librarian: 'Sees two players, one an Outsider',
  investigator: 'Sees two players, one a Minion',
  chef: 'Counts evil players who sit together',
  empath: 'Feels if the neighbors are evil',
  fortuneteller: 'Asks about two players every night',
  undertaker: 'Learns who was executed',
  monk: 'Protects one player every night',
  ravenkeeper: 'Dies at night, learns one character',
  virgin: 'Nominate them at your own risk',
  slayer: 'Has one shot at the Demon',
  soldier: 'Safe from the Demon',
  mayor: 'Can win without an execution',
  butler: 'Votes only when their master does',
  drunk: 'Thinks they are somebody else',
  recluse: 'Good, but looks evil',
  saint: 'Must never be executed',
  poisoner: 'Breaks one ability every night',
  spy: 'Sees every character',
  scarletwoman: 'Takes over when the Demon dies',
  baron: 'Brings two more Outsiders',
  imp: 'Kills one player every night',
};

const WHEN: Record<Role['wakes'], string | null> = {
  first: 'First night only',
  every: 'Every night',
  others: 'Every night but the first',
  death: 'If killed at night',
  never: null,
};

const meet = (role: RoleId): Slide => ({
  id: 'meet',
  title: roleName(role),
  say: roleOf(role).ability,
  scene: { kind: 'role', role, short: SHORT[role], when: WHEN[roleOf(role).wakes] },
});

type Show = (picks: string[]) => Slide[];

// Characters who act by day, or just are who they are ---------------------------------------------

const virgin: Show = (picks) => {
  const cast: Cast = ['virgin', 'chef', 'imp', 'monk', 'poisoner', 'butler', 'empath'];
  const before = seatPeople(cast);
  const by = picks[0] ?? holderOf(before, 'chef');
  const trap = teamOf(roleAt(before, by)) === 'townsfolk';
  const after = seatPeople(cast);
  after.stage = 'day';
  if (trap) execute(after, by, 'virgin');
  return [
    {
      id: 'table-day',
      title: 'The Virgin is nominated',
      say: 'Watch what happens the first time somebody nominates the Virgin.',
      scene: still(look(before, { sky: 'day', known: ['s0'], lit: ['s0'], links: picks.length > 0 ? point(by, 's0') : [] })),
      pick: { count: 1, blocked: ['s0'], hint: 'Tap who nominates' },
    },
    {
      id: 'table-result',
      title: trap ? 'Townsfolk die on the spot' : 'Nothing happens',
      ...(trap ? {} : { line: 'Not a Townsfolk' }),
      say: trap
        ? `${nameOf(before, by)} is the ${roleName(roleAt(before, by))}, a Townsfolk, and dies at once. Now the town knows that both of them are most likely good.`
        : `${nameOf(before, by)} is the ${roleName(roleAt(before, by))}, so nothing happens and the vote goes on. It only works the first time.`,
      scene: still(look(after, { sky: 'day', known: ['s0', by], lit: [by], ...(trap ? { badges: { [by]: 'blade' } } : { links: point(by, 's0') }) })),
    },
  ];
};

const slayer: Show = (picks) => {
  const cast: Cast = ['slayer', 'monk', 'imp', 'chef', 'poisoner', 'saint', 'empath'];
  const before = seatPeople(cast);
  const target = picks[0] ?? holderOf(before, 'imp');
  const hit = roleAt(before, target) === 'imp';
  const after = seatPeople(cast);
  after.stage = 'day';
  if (hit) killSeat(after, target);
  return [
    {
      id: 'table-day',
      title: 'One shot per game',
      say: 'At any time by day the Slayer says out loud who they shoot. Anybody may pretend to be the Slayer.',
      scene: still(look(before, { sky: 'day', known: ['s0'], lit: ['s0', ...picks], links: picks.map((to) => ({ from: 's0', to, kind: 'kill' })) })),
      pick: { count: 1, blocked: ['s0'], hint: 'Tap the target' },
    },
    {
      id: 'table-result',
      title: hit ? 'A hit! The Demon is dead' : 'Nothing happens',
      say: hit ? 'The Demon dies at once, and good wins.' : 'It was not the Demon. Or it was not the real Slayer. Nobody can be sure.',
      scene: still(look(after, { sky: 'day', known: hit ? ['s0', target] : ['s0'], lit: [target], ...(hit ? { middle: { word: 'Good wins', team: 'townsfolk' } } : { middle: { icon: 'help' } }) })),
    },
  ];
};

const soldier: Show = () => {
  const game = seatPeople(['soldier', 'chef', 'monk', 'imp', 'poisoner', 'saint', 'empath']);
  const demon = holderOf(game, 'imp');
  return [
    {
      id: 'table-attack',
      title: 'The Demon attacks',
      say: 'At night the Demon chooses the Soldier. The attack does nothing.',
      scene: steps([
        look(game, { sky: 'night', awake: [demon], known: ['s0', demon] }),
        look(game, { sky: 'night', awake: [demon], known: ['s0', demon], lit: ['s0'], badges: { s0: 'shield' }, links: [{ from: demon, to: 's0', kind: 'kill', stopped: true }] }),
      ]),
    },
    {
      id: 'table-morning',
      title: 'Nobody died',
      say: 'The Soldier can still be executed, and poison makes them as weak as anybody.',
      scene: still(look(game, { sky: 'day', known: ['s0'], lit: ['s0'], middle: { icon: 'sun' } })),
    },
  ];
};

const mayor: Show = () => {
  const cast: Cast = ['mayor', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'saint'];
  const game = seatPeople(cast);
  const demon = holderOf(game, 'imp');
  const other = holderOf(game, 'chef');
  const end = seatPeople(cast);
  for (const id of ['s1', 's3', 's4', 's6']) killSeat(end, id);
  const after = seatPeople(cast);
  killSeat(after, other);
  const alive = alivePlayers(end).map((s) => s.id);
  return [
    {
      id: 'table-three',
      title: 'Three alive, no execution',
      say: 'When only three players are left and the town executes nobody that day, the Mayor wins.',
      scene: still(look(end, { sky: 'day', known: ['s0'], lit: alive, middle: { number: 3 } })),
    },
    {
      id: 'table-win',
      title: 'The Mayor wins it for good',
      say: 'Even with the Demon still alive.',
      scene: still(look(end, { sky: 'day', known: 'all', lit: ['s0'], middle: { word: 'Good wins', team: 'townsfolk' } })),
    },
    {
      id: 'table-night',
      title: 'At night, often lucky',
      say: `When the Demon attacks the Mayor, I may let somebody else die instead. Here it is ${nameOf(game, other)}.`,
      scene: steps([
        look(game, { sky: 'night', awake: [demon], known: ['s0', demon], lit: ['s0'], links: [{ from: demon, to: 's0', kind: 'kill', stopped: true }] }),
        look(game, { sky: 'night', awake: [demon], known: ['s0', demon], lit: [other], links: [{ from: demon, to: 's0', kind: 'kill', stopped: true }, { from: 's0', to: other, kind: 'kill' }] }),
        look(after, { sky: 'day', known: ['s0', demon], lit: [other], middle: { icon: 'sun' } }),
      ], 1700),
    },
  ];
};

const recluse: Show = () => {
  const game = seatPeople(['recluse', 'empath', 'monk', 'imp', 'chef', 'poisoner', 'virgin']);
  return [
    {
      id: 'table-looks',
      title: 'Good, but may look evil',
      say: 'The Recluse is on the good team. But when somebody checks them, I may let them look like a Minion or the Demon.',
      scene: loop([look(game, { sky: 'day', known: ['s0'], lit: ['s0'] }), look(game, { sky: 'day', known: ['s0'], as: { s0: 'imp' }, lit: ['s0'] })]),
    },
  ];
};

const saint: Show = () => {
  const cast: Cast = ['saint', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath'];
  const game = seatPeople(cast);
  const after = seatPeople(cast);
  after.stage = 'day';
  execute(after, 's0', 'vote');
  const voters = ['s1', 's2', 's4', 's5'];
  return [
    {
      id: 'table-vote',
      title: 'The town votes them out',
      say: 'The Saint says who they are, but nobody believes them.',
      scene: steps([look(game, { sky: 'day', known: ['s0'], lit: ['s0'] }), ...voters.map((_, i) => look(game, { sky: 'day', known: ['s0'], lit: ['s0'], up: voters.slice(0, i + 1), middle: { number: i + 1, word: 'of 4' } }))], 600),
    },
    {
      id: 'table-end',
      title: 'Executed? Evil wins',
      say: 'The game is over on the spot, and the good team has lost. Dying at night is harmless.',
      scene: still(look(after, { sky: 'day', known: ['s0', 's2', 's4'], lit: ['s0'], badges: { s0: 'blade' }, middle: { word: 'Evil wins', team: 'demon' } })),
    },
  ];
};

const baron: Show = () => {
  const without = seatPeople(['baron', 'chef', 'monk', 'imp', 'empath', 'virgin', 'mayor']);
  const changed = ['s2', 's5'];
  const added = { s2: 'saint', s5: 'recluse' } as const;
  return [
    {
      id: 'table-swap',
      title: 'Two more Outsiders',
      say: 'This happens before the game begins, while I choose the characters. There are fewer helpers and more trouble for the good team.',
      scene: loop([look(without, { sky: 'day' }), look(without, { sky: 'day', as: added, lit: changed })]),
    },
    {
      id: 'table-count',
      title: 'Count the Outsiders',
      say: 'If more players claim to be Outsiders than there should be, there may be a Baron.',
      scene: still(look(without, { sky: 'day', known: changed, as: added, lit: changed, talk: changed, middle: { number: 2, team: 'outsider' } })),
    },
  ];
};

/** For characters who are not woken at night, or whose ability has nothing to do with it. */
const SHOWS: Partial<Record<RoleId, Show>> = { virgin, slayer, soldier, mayor, recluse, saint, baron };

/** Who this is and what they do, in pictures that every device draws for itself. */
export const roleSlides = (role: RoleId, picks: string[]): Slide[] => [meet(role), ...(SHOWS[role]?.(picks) ?? [])];
