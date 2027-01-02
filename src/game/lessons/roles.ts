import { execute } from '../day';
import { killSeat } from '../effects';
import { alignmentOf, roleName, roleOf, teamOf, type Role } from '../roles';
import { alivePlayers } from '../seating';
import type { RoleId } from '../types';
import type { Slide } from './scene';
import { holderOf, look, nameOf, point, roleAt, seatPeople, still, type Cast } from './table';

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

  grandmother: 'Knows one good player for certain',
  sailor: 'Cannot die, unless they are drunk',
  chambermaid: 'Counts who was awake',
  exorcist: 'Can keep the Demon asleep',
  innkeeper: 'Protects two, but one is drunk',
  gambler: 'Guesses characters, or dies',
  gossip: 'Tells the truth, and somebody dies',
  courtier: 'Makes one character drunk',
  professor: 'Brings back a dead Townsfolk',
  minstrel: 'Dead Minion, everybody drunk',
  tealady: 'Good neighbors cannot die',
  pacifist: 'Good players may survive executions',
  fool: 'Survives the first time',
  goon: 'Joins whoever chooses them first',
  lunatic: 'Only thinks they are the Demon',
  tinker: 'Can die at any moment',
  moonchild: 'Dies, and takes somebody along',
  godfather: 'Kills when Outsiders die',
  devilsadvocate: 'Saves one player from execution',
  assassin: 'Kills once, whatever protects',
  mastermind: 'Gets one more day',
  zombuul: 'Dies twice',
  pukka: 'Poisons first, kills later',
  shabaloth: 'Kills two every night',
  po: 'Kills one, or waits for three',

  ogre: 'Joins the side of a friend',
  boffin: 'Gives the Demon a good ability',
  marionette: 'Is evil, and does not know it',

  clockmaker: 'Knows how far evil sits apart',
  artist: 'Has one question, yes or no',
  sage: 'Dies, and learns who it was',
  klutz: 'Dies, and has to choose well',
  dreamer: 'Sees two characters, and one is right',
  oracle: 'Counts the evil among the dead',
  savant: 'Hears a truth and a lie daily',
  philosopher: 'Chooses a good ability to have',
};

const WHEN: Record<Role['wakes'], string | null> = {
  first: 'First night only',
  every: 'Every night',
  others: 'Every night but the first',
  death: 'If killed at night',
  never: null,
};

/** For those who are woken under a condition. */
const ONLY: Partial<Record<RoleId, string>> = {
  courtier: 'Until they use it',
  professor: 'Until they use it',
  assassin: 'Until they use it',
  godfather: 'If an Outsider died',
  zombuul: 'If nobody died today',
  goon: 'When they change sides',
  lunatic: 'Like a Demon',
  boffin: 'First night, with the Demon',
  sage: 'If the Demon kills them',
  philosopher: 'Until they choose',
};

const meet = (role: RoleId): Slide => ({
  id: 'meet',
  title: roleName(role),
  say: roleOf(role).ability,
  scene: { kind: 'role', role, short: SHORT[role], when: ONLY[role] ?? WHEN[roleOf(role).wakes] },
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
      scene: still(look(game, { sky: 'night', awake: [demon], known: ['s0', demon], lit: ['s0'], badges: { s0: 'shield' }, links: [{ from: demon, to: 's0', kind: 'kill', stopped: true }] })),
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
      scene: still(look(game, { sky: 'night', awake: [demon], known: ['s0', demon], lit: [other], links: [{ from: demon, to: 's0', kind: 'kill', stopped: true }, { from: 's0', to: other, kind: 'kill' }] })),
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
      scene: still(look(game, { sky: 'day', known: ['s0'], also: { s0: 'imp' }, lit: ['s0'] })),
    },
  ];
};

const saint: Show = () => {
  const cast: Cast = ['saint', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath'];
  const game = seatPeople(cast);
  const after = seatPeople(cast);
  after.stage = 'day';
  execute(after, 's0', 'vote');
  // Not the two at the bottom, whose hands would be up in the number.
  const voters = ['s1', 's2', 's5', 's6'];
  return [
    {
      id: 'table-vote',
      title: 'The town votes them out',
      say: 'The Saint says who they are, but nobody believes them.',
      scene: still(look(game, { sky: 'day', known: ['s0'], lit: ['s0'], up: voters, middle: { number: 4, word: 'votes' } })),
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
      scene: still(look(without, { sky: 'day', as: added, lit: changed })),
    },
    {
      id: 'table-count',
      title: 'Count the Outsiders',
      say: 'If more players claim to be Outsiders than there should be, there may be a Baron.',
      scene: still(look(without, { sky: 'day', known: changed, as: added, lit: changed, talk: changed, middle: { number: 2, team: 'outsider' } })),
    },
  ];
};

// Bad Moon Rising ---------------------------------------------------------------------------------

const grandmother: Show = () => {
  const cast: Cast = ['grandmother', 'innkeeper', 'gambler', 'po', 'fool', 'godfather', 'gossip'];
  const game = seatPeople(cast);
  const after = seatPeople(cast);
  for (const id of ['s0', 's2']) killSeat(after, id);
  const [child, demon] = [holderOf(game, 'gambler'), holderOf(game, 'po')];
  return [
    {
      id: 'table-family',
      title: 'Two who belong together',
      say: 'The Grandmother knows one good player for certain: their grandchild. The two can trust each other from the first day on.',
      scene: still(look(game, { sky: 'day', known: ['s0', child], lit: ['s0', child], links: [{ from: 's0', to: child, kind: 'bond' }] })),
    },
    {
      id: 'table-both',
      title: 'They die together',
      say: 'If the Demon kills the grandchild, the Grandmother dies as well. If the grandchild is executed, the Grandmother lives.',
      scene: still(look(after, { sky: 'night', awake: [demon], known: ['s0', child, demon], lit: ['s0', child], links: [{ from: demon, to: child, kind: 'kill' }] })),
    },
  ];
};

const gossip: Show = () => {
  const cast: Cast = ['gossip', 'exorcist', 'fool', 'po', 'assassin', 'tinker', 'innkeeper'];
  const game = seatPeople(cast);
  const after = seatPeople(cast);
  const victim = holderOf(game, 'exorcist');
  killSeat(after, victim);
  return [
    {
      id: 'table-talk',
      title: 'They say something out loud',
      say: 'Once a day the Gossip says something about the game, so that everybody can hear it. I do not say whether it is true.',
      scene: still(look(game, { sky: 'day', known: ['s0'], lit: ['s0'], talk: ['s0'] })),
    },
    {
      id: 'table-true',
      title: 'True? Then somebody dies',
      say: 'If it was true, somebody dies that night, whatever the Demon does. I decide who. If it was not true, nothing happens.',
      scene: still(look(after, { sky: 'day', known: ['s0'], lit: [victim], middle: { icon: 'sun' } })),
    },
  ];
};

const minstrel: Show = () => {
  const cast: Cast = ['minstrel', 'chambermaid', 'godfather', 'po', 'fool', 'professor', 'gossip'];
  const game = seatPeople(cast);
  game.stage = 'day';
  execute(game, holderOf(game, 'godfather'), 'vote', false);
  const [minion, demon] = [holderOf(game, 'godfather'), holderOf(game, 'po')];
  const others = game.seats.map((s) => s.id).filter((id) => id !== 's0' && id !== minion);
  return [
    {
      id: 'table-vote',
      title: 'A Minion is executed',
      say: 'It has to be a Minion, and they have to die of it.',
      scene: still(look(game, { sky: 'day', known: ['s0', minion], lit: [minion], badges: { [minion]: 'blade' } })),
    },
    {
      id: 'table-drunk',
      title: 'Everybody else is drunk',
      say: 'Until tomorrow evening nobody’s ability works, not even the Demon’s. Only the Minstrel stays sober.',
      scene: still(look(game, { sky: 'night', awake: [demon], known: ['s0', demon], weak: others, lit: ['s0'] })),
    },
  ];
};

const tealady: Show = () => {
  const good = seatPeople(['tealady', 'gambler', 'exorcist', 'po', 'fool', 'godfather', 'professor']);
  const mixed = seatPeople(['tealady', 'assassin', 'exorcist', 'po', 'fool', 'gambler', 'professor']);
  const [left, right, demon] = ['s6', 's1', 's3'];
  return [
    {
      id: 'table-safe',
      title: 'Two good neighbors are safe',
      say: 'As long as both living neighbors are good, neither of them can die. Not at night, and not by execution.',
      scene: still(look(good, { sky: 'day', known: ['s0', left, right], lit: [left, right], badges: { [left]: 'shield', [right]: 'shield' } })),
    },
    {
      id: 'table-evil',
      title: 'One is evil? Nobody is safe',
      say: 'If one of the two is evil, neither is protected. So when a neighbor dies, the Tea Lady knows that something is wrong.',
      scene: still(look(mixed, { sky: 'night', awake: [demon], known: ['s0', left, right, demon], lit: [left], links: [{ from: demon, to: left, kind: 'kill' }] })),
    },
  ];
};

const pacifist: Show = () => {
  const cast: Cast = ['pacifist', 'po', 'exorcist', 'courtier', 'fool', 'godfather', 'gossip'];
  const game = seatPeople(cast);
  const after = seatPeople(cast);
  const victim = holderOf(game, 'courtier');
  after.stage = 'day';
  execute(after, victim, 'vote', true);
  const voters = ['s1', 's2', 's5', 's6'];
  return [
    {
      id: 'table-vote',
      title: 'A good player is executed',
      say: 'The town has made a mistake, as it often does.',
      scene: still(look(game, { sky: 'day', known: ['s0', victim], lit: [victim], up: voters, middle: { number: 4, word: 'votes' } })),
    },
    {
      id: 'table-lives',
      title: 'But they may survive',
      say: 'If there is a Pacifist, I may let a good player live. I say that they were executed and are still alive, but not why.',
      scene: still(look(after, { sky: 'day', known: ['s0', victim], lit: [victim], badges: { [victim]: 'shield' } })),
    },
  ];
};

const fool: Show = () => {
  const cast: Cast = ['fool', 'courtier', 'exorcist', 'po', 'chambermaid', 'godfather', 'gossip'];
  const game = seatPeople(cast);
  const demon = holderOf(game, 'po');
  const after = seatPeople(cast);
  killSeat(after, 's0');
  return [
    {
      id: 'table-once',
      title: 'The first time, they live',
      say: 'Whatever would kill the Fool the first time does nothing. At night nobody is told about it, not even the Fool.',
      scene: still(look(game, { sky: 'night', awake: [demon], known: ['s0', demon], lit: ['s0'], badges: { s0: 'shield' }, links: [{ from: demon, to: 's0', kind: 'kill', stopped: true }] })),
    },
    {
      id: 'table-twice',
      title: 'The second time, they die',
      say: 'After that the Fool is like anybody else.',
      scene: still(look(after, { sky: 'day', known: ['s0'], lit: ['s0'], badges: { s0: 'blade' } })),
    },
  ];
};

const tinker: Show = () => {
  const cast: Cast = ['tinker', 'courtier', 'exorcist', 'po', 'chambermaid', 'godfather', 'gossip'];
  const after = seatPeople(cast);
  killSeat(after, 's0');
  return [
    {
      id: 'table-gone',
      title: 'Alive, and suddenly dead',
      say: 'I may let the Tinker die at any moment, by day or by night. Nobody did it, and it means nothing.',
      scene: still(look(after, { sky: 'day', known: ['s0'], lit: ['s0'], middle: { icon: 'help' } })),
    },
  ];
};

const moonchild: Show = (picks) => {
  const cast: Cast = ['moonchild', 'courtier', 'exorcist', 'po', 'chambermaid', 'godfather', 'gossip'];
  const before = seatPeople(cast);
  killSeat(before, 's0');
  const chosen = picks[0] ?? holderOf(before, 'courtier');
  const dies = alignmentOf(roleAt(before, chosen)) === 'good';
  const after = seatPeople(cast);
  for (const id of ['s0', ...(dies ? [chosen] : [])]) killSeat(after, id);
  return [
    {
      id: 'table-day',
      title: 'Dead, they choose somebody',
      say: 'When the Moonchild hears that they are dead, they choose a living player right away, so that everybody can hear it.',
      scene: still(look(before, { sky: 'day', known: ['s0'], lit: ['s0', ...picks], links: point('s0', ...picks) })),
      pick: { count: 1, blocked: ['s0'], hint: 'Tap who they choose' },
    },
    {
      id: 'table-result',
      title: dies ? 'Good? They die tonight' : 'Evil? Nothing happens',
      say: dies
        ? `${nameOf(before, chosen)} is good, and dies that night. The town has lost two players instead of one.`
        : `${nameOf(before, chosen)} is evil, so nothing happens. In the morning everybody can see that ${nameOf(before, chosen)} is still alive.`,
      scene: still(look(after, { sky: 'day', known: ['s0', chosen], lit: [chosen], middle: { icon: 'sun' } })),
    },
  ];
};

const mastermind: Show = (picks) => {
  const cast: Cast = ['mastermind', 'courtier', 'exorcist', 'po', 'chambermaid', 'fool', 'gossip'];
  const game = seatPeople(cast);
  const demon = holderOf(game, 'po');
  killSeat(game, demon);
  const chosen = picks[0] ?? holderOf(game, 'exorcist');
  const wins = alignmentOf(roleAt(game, chosen)) === 'good' ? 'evil' : 'good';
  const end = seatPeople(cast);
  for (const id of [demon, chosen]) killSeat(end, id);
  return [
    {
      id: 'table-demon',
      title: 'The Demon is executed',
      say: 'Without a Mastermind, good would have won now. But I only say that the game goes on, and that night the Demon kills nobody.',
      scene: still(look(game, { sky: 'day', known: ['s0', demon], lit: [demon], badges: { [demon]: 'blade' } })),
    },
    {
      id: 'table-day',
      title: 'There is one more day',
      say: 'Now everything depends on whether somebody is executed today, and who. If it is nobody, good wins.',
      scene: still(look(game, { sky: 'day', known: ['s0', demon], lit: picks })),
      pick: { count: 1, blocked: [demon], hint: 'Tap who is executed' },
    },
    {
      id: 'table-result',
      title: wins === 'evil' ? 'A good player? Evil wins' : 'An evil player? Good wins',
      say: `${nameOf(game, chosen)} is the ${roleName(roleAt(game, chosen))}. Whoever is executed on this last day loses the game for their team.`,
      scene: still(look(end, { sky: 'day', known: 'all', lit: [chosen], badges: { [chosen]: 'blade' }, middle: { word: wins === 'evil' ? 'Evil wins' : 'Good wins', team: wins === 'evil' ? 'demon' : 'townsfolk' } })),
    },
  ];
};

const zombuul: Show = () => {
  const cast: Cast = ['zombuul', 'courtier', 'exorcist', 'gambler', 'chambermaid', 'godfather', 'gossip'];
  const game = seatPeople(cast);
  game.stage = 'day';
  execute(game, 's0', 'vote', false);
  const victim = holderOf(game, 'gambler');
  return [
    {
      id: 'table-dies',
      title: 'Executed, and seems dead',
      say: 'The first time the Zombuul dies, I say that they are dead. Really they are still alive, and the game goes on.',
      scene: still(look(game, { sky: 'day', known: ['s0'], lit: ['s0'], badges: { s0: 'blade' } })),
    },
    {
      id: 'table-night',
      title: 'But they still wake up',
      say: 'After a day on which nobody died, the Zombuul wakes and kills. The next time they are executed, they really die.',
      scene: still(look(game, { sky: 'night', awake: ['s0'], known: ['s0'], lit: [victim], links: [{ from: 's0', to: victim, kind: 'kill' }] })),
    },
  ];
};

// From other scripts ------------------------------------------------------------------------------

const ogre: Show = (picks) => {
  const game = seatPeople(['ogre', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath']);
  const friend = picks[0] ?? holderOf(game, 'poisoner');
  const evil = alignmentOf(roleAt(game, friend)) === 'evil';
  return [
    {
      id: 'table-friend',
      title: 'They choose a friend',
      say: 'On the first night the Ogre points at another player. From then on they are on the same side, whichever that is.',
      scene: still(look(game, { sky: 'night', awake: ['s0'], known: ['s0'], lit: ['s0', ...picks], links: point('s0', ...picks) })),
      pick: { count: 1, blocked: ['s0'], hint: 'Tap who they choose' },
    },
    {
      id: 'table-side',
      title: evil ? 'An evil friend? Evil Ogre' : 'A good friend? Good Ogre',
      say: `${nameOf(game, friend)} is the ${roleName(roleAt(game, friend))}, so the Ogre ${evil ? 'wins with the evil team now' : 'stays on the good team'}. Nobody tells them.`,
      scene: still(look(game, { sky: 'day', known: ['s0', friend], lit: ['s0', friend], links: [{ from: 's0', to: friend, kind: 'bond' }] })),
    },
  ];
};

const boffin: Show = () => {
  const game = seatPeople(['boffin', 'chef', 'imp', 'monk', 'virgin', 'saint', 'soldier']);
  const demon = holderOf(game, 'imp');
  return [
    {
      id: 'table-both',
      title: 'The Demon can do more',
      say: 'On top of killing, the Demon has the ability of a good character that nobody has. Here it is the Empath.',
      scene: still(look(game, { sky: 'night', awake: ['s0', demon], known: ['s0', demon], also: { [demon]: 'empath' }, lit: [demon], links: [{ from: 's0', to: demon, kind: 'bond' }] })),
    },
    {
      id: 'table-over',
      title: 'Until the Boffin dies',
      say: 'The Demon can prove an ability that nobody would expect of them. When the Boffin dies, that is over.',
      scene: still(look(after(game, 's0'), { sky: 'day', known: ['s0', demon], lit: ['s0'], badges: { s0: 'blade' } })),
    },
  ];
};

const marionette: Show = () => {
  const game = seatPeople(['marionette', 'imp', 'monk', 'chef', 'poisoner', 'virgin', 'soldier']);
  return [
    {
      id: 'table-thinks',
      title: 'They think they are good',
      say: 'The Marionette is given a good character, here the Empath, and believes it. Really they are a Minion, and nothing they do works.',
      scene: still(look(game, { sky: 'day', known: ['s0'], also: { s0: 'empath' }, lit: ['s0'] })),
    },
    {
      id: 'table-knows',
      title: 'Only the Demon knows',
      say: 'They sit right next to the Demon, who learns on the first night who they are. The other Minions do not.',
      scene: still(look(game, { sky: 'night', awake: ['s1'], known: ['s0', 's1'], lit: ['s0'], links: [{ from: 's1', to: 's0', kind: 'bond' }] })),
    },
  ];
};

// Sects & Violets ---------------------------------------------------------------------------------

const clockmaker: Show = () => {
  // On the right, where the arrows stay clear of the number.
  const game = seatPeople(['clockmaker', 'imp', 'monk', 'poisoner', 'chef', 'virgin', 'empath']);
  const [demon, between, minion] = [holderOf(game, 'imp'), holderOf(game, 'monk'), holderOf(game, 'poisoner')];
  return [
    {
      id: 'table-steps',
      title: 'Count from the Demon',
      say: 'I count from the Demon to the nearest Minion, the shorter way round. If they sit side by side, it is one step. Here it is two.',
      scene: still(look(game, { sky: 'day', known: [demon, minion], lit: [demon, minion], links: [...point(demon, between), ...point(between, minion)], middle: { number: 2, word: 'steps' } })),
    },
  ];
};

const artist: Show = (picks) => {
  const game = seatPeople(['artist', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath']);
  const about = picks[0] ?? holderOf(game, 'poisoner');
  const evil = alignmentOf(roleAt(game, about)) === 'evil';
  return [
    {
      id: 'table-question',
      title: 'One question, in private',
      say: 'Once per game, by day, the Artist takes me aside and asks me anything that has yes or no for an answer. Here they ask whether somebody is evil.',
      scene: still(look(game, { sky: 'day', known: ['s0'], lit: ['s0', ...picks], talk: ['s0'], middle: { icon: 'help' } })),
      pick: { count: 1, blocked: ['s0'], hint: 'Tap who it is about' },
    },
    {
      id: 'table-answer',
      title: `“Is ${nameOf(game, about)} evil?”`,
      say: `${nameOf(game, about)} is ${evil ? 'evil' : 'good'}, and I have to tell the truth, unless the Artist is drunk or poisoned. After that they cannot ask me anything else.`,
      scene: still(look(game, { sky: 'day', known: ['s0'], lit: ['s0', about], middle: { word: evil ? 'Yes' : 'No' } })),
    },
  ];
};

const sage: Show = () => {
  const cast: Cast = ['sage', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath'];
  const game = seatPeople(cast);
  const [demon, other] = [holderOf(game, 'imp'), holderOf(game, 'virgin')];
  return [
    {
      id: 'table-killed',
      title: 'The Demon kills the Sage',
      say: 'It has to be the Demon. If the town executes the Sage, they learn nothing.',
      scene: still(look(game, { sky: 'night', awake: [demon], known: ['s0', demon], lit: ['s0'], links: [{ from: demon, to: 's0', kind: 'kill' }] })),
    },
    {
      id: 'table-suspects',
      title: 'One of two is the Demon',
      say: 'In the morning everybody hears that the Sage is dead. But the dead can talk, so now the town knows two suspects.',
      scene: still(look(after(game, 's0'), { sky: 'day', known: ['s0'], lit: [demon, other], talk: ['s0'], links: point('s0', demon, other) })),
    },
  ];
};

const klutz: Show = (picks) => {
  const cast: Cast = ['klutz', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath'];
  const before = after(seatPeople(cast), 's0');
  const chosen = picks[0] ?? holderOf(before, 'poisoner');
  const evil = alignmentOf(roleAt(before, chosen)) === 'evil';
  return [
    {
      id: 'table-day',
      title: 'Dead, they choose somebody',
      say: 'When the Klutz hears that they are dead, they choose a living player right away, so that everybody can hear it.',
      scene: still(look(before, { sky: 'day', known: ['s0'], lit: ['s0', ...picks], links: point('s0', ...picks) })),
      pick: { count: 1, blocked: ['s0'], hint: 'Tap who they choose' },
    },
    {
      id: 'table-result',
      title: evil ? 'An evil player? Evil wins' : 'A good one? Nothing happens',
      say: evil ? `${nameOf(before, chosen)} is evil, so the good team has lost, and the game is over on the spot.` : `${nameOf(before, chosen)} is good, so the game goes on. Now everybody knows that they can trust ${nameOf(before, chosen)}.`,
      scene: still(look(before, { sky: 'day', known: evil ? 'all' : ['s0'], lit: [chosen], ...(evil ? { middle: { word: 'Evil wins', team: 'demon' } } : { links: point('s0', chosen) }) })),
    },
  ];
};

const dreamer: Show = () => {
  const game = seatPeople(['dreamer', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath']);
  const seen = holderOf(game, 'poisoner');
  return [
    {
      id: 'table-two',
      title: 'One of them is right',
      say: `The Dreamer points at ${nameOf(game, seen)}, and is shown a good character and an evil one. ${nameOf(game, seen)} really is one of the two, but I do not say which.`,
      scene: still(look(game, { sky: 'night', awake: ['s0'], known: ['s0', seen], as: { [seen]: 'mayor' }, also: { [seen]: 'poisoner' }, lit: [seen], links: point('s0', seen) })),
    },
  ];
};

const oracle: Show = () => {
  const game = seatPeople(['oracle', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath']);
  const [good, evil] = [holderOf(game, 'chef'), holderOf(game, 'poisoner')];
  return [
    {
      id: 'table-dead',
      title: 'How many dead are evil?',
      say: `Two players are dead. ${nameOf(game, evil)} was evil and ${nameOf(game, good)} was not, so the Oracle is shown a 1. They do not learn who it is about.`,
      scene: still(look(after(after(game, good), evil), { sky: 'night', awake: ['s0'], known: ['s0', good, evil], lit: [evil], middle: { number: 1 } })),
    },
  ];
};

const savant: Show = () => {
  const game = seatPeople(['savant', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath']);
  const [one, other] = [holderOf(game, 'monk'), holderOf(game, 'poisoner')];
  return [
    {
      id: 'table-visit',
      title: 'Two things, once a day',
      say: 'Once a day the Savant may take me aside, and I tell them two things about the game. One is true, and the other is false. I do not say which.',
      scene: still(look(game, { sky: 'day', known: ['s0'], lit: ['s0'], talk: ['s0'], middle: { number: 2, word: 'things' } })),
    },
    {
      id: 'table-pair',
      title: 'One is true, but which?',
      line: `“${nameOf(game, one)} is evil.” “${nameOf(game, other)} is evil.”`,
      say: `This is what the Savant heard today. So exactly one of the two is evil, and they have to find out who. Tomorrow they can come back for two more things.`,
      scene: still(look(game, { sky: 'day', known: ['s0'], lit: [one, other], middle: { icon: 'help' } })),
    },
  ];
};

const philosopher: Show = () => {
  const game = seatPeople(['philosopher', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath']);
  const real = holderOf(game, 'monk');
  return [
    {
      id: 'table-chosen',
      title: 'They take one good ability',
      say: 'Here the Philosopher has chosen the Monk. From now on I wake them every night, and they can protect somebody, like a Monk.',
      scene: still(look(game, { sky: 'night', awake: ['s0'], known: ['s0'], also: { s0: 'monk' }, lit: ['s0'] })),
    },
    {
      id: 'table-drunk',
      title: 'The real one is drunk',
      say: `${nameOf(game, real)} is the Monk, and does not know that their ability has stopped working. It comes back if the Philosopher dies.`,
      scene: still(look(game, { sky: 'night', awake: ['s0'], known: ['s0', real], also: { s0: 'monk' }, weak: [real], lit: [real] })),
    },
  ];
};

/** The same table once this player is dead. */
function after(game: ReturnType<typeof seatPeople>, id: string): ReturnType<typeof seatPeople> {
  const later = structuredClone(game);
  killSeat(later, id);
  return later;
}

/** For characters who are not woken at night, or whose ability is about something else as well. */
const SHOWS: Partial<Record<RoleId, Show>> = {
  virgin,
  slayer,
  soldier,
  mayor,
  recluse,
  saint,
  baron,
  grandmother,
  gossip,
  minstrel,
  tealady,
  pacifist,
  fool,
  tinker,
  moonchild,
  mastermind,
  zombuul,
  ogre,
  boffin,
  marionette,
  clockmaker,
  artist,
  sage,
  klutz,
  dreamer,
  oracle,
  savant,
  philosopher,
};

/** Who this is and what they do, in pictures that every device draws for itself. */
export const roleSlides = (role: RoleId, picks: string[]): Slide[] => [meet(role), ...(SHOWS[role]?.(picks) ?? [])];
