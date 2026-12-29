import { execute } from '../day';
import { killSeat } from '../effects';
import { TEAMS, teamCount } from '../roles';
import { baseCounts, isTableSize, outsiderCounts } from '../setup';
import type { Party, Slide } from './scene';
import { WOLVES, holderOf, look, point, seatPeople, still, village, type Cast } from './table';

/** For anybody who has never played a game of this kind. Wolves and villagers, and nothing yet about ours. */
export function deduction(): Slide[] {
  return [
    {
      id: 'games',
      title: 'Do you know one of these?',
      line: 'They share one idea',
      say: 'Has anybody played one of these, or watched it on TV? They all work the same way: somebody at the table is secretly against you, and you have to find out who.',
      scene: { kind: 'picture', picture: 'games' },
    },
    {
      id: 'table-sides',
      title: 'A few against the many',
      line: 'Only the few know',
      say: 'Everybody gets a secret role. Most are villagers, who know nothing about each other. A few are wolves. They know each other, and pretend to be villagers.',
      scene: still(village({ sky: 'night', lit: WOLVES, links: [{ from: WOLVES[0]!, to: WOLVES[1]!, kind: 'bond' }] })),
    },
    {
      id: 'table-night',
      title: 'At night, the wolves strike',
      line: 'Everybody else is asleep',
      say: 'At night everybody closes their eyes. Then only the wolves open theirs, and without a word they agree on somebody to kill.',
      scene: still(village({ sky: 'night', awake: WOLVES, lit: ['s0'], links: WOLVES.map((from) => ({ from, to: 's0', kind: 'kill' })) })),
    },
    {
      id: 'table-day',
      title: 'By day, everybody talks',
      line: 'And somebody is lying',
      say: 'In the morning one of you is out. Now you talk it over: who was it? The wolves talk as well, and try to make you suspect the wrong person.',
      scene: still(village({ sky: 'day', dead: ['s0'], talk: ['s1', 's2', 's4', 's7'] })),
    },
    {
      id: 'table-vote',
      title: 'Then you vote somebody out',
      line: 'Right or wrong',
      say: 'When you have talked enough, you vote one player out of the game. With luck it is a wolf. Quite often it is not. Then the next night begins.',
      scene: still(village({ sky: 'day', dead: ['s0'], lit: ['s2'], up: ['s1', 's3', 's5', 's7'] })),
    },
    {
      id: 'ending',
      title: 'Until one side has won',
      say: 'The villagers win once all the wolves are out. The wolves win as soon as there are as many of them as of the others, because then nobody can vote them out any more.',
      scene: { kind: 'picture', picture: 'ending' },
    },
  ];
}

// What each side is after, word for word the same wherever it is said ------------------------------

const goodGoal = (say: string): Slide => {
  const table = seatPeople(['imp', 'monk', 'chef', 'empath', 'poisoner', 'virgin', 'saint']);
  const demon = holderOf(table, 'imp');
  table.stage = 'day';
  execute(table, demon, 'vote', false);
  return {
    id: 'table-good',
    title: 'Good wins if the Demon dies',
    line: 'So vote to execute them',
    team: 'townsfolk',
    say,
    scene: still(look(table, { sky: 'day', known: [demon], lit: [demon], up: ['s1', 's2', 's5', 's6'], middle: { icon: 'blade' } })),
  };
};

const evilGoal = (say: string): Slide => {
  const table = seatPeople(['imp', 'empath', 'chef', 'virgin', 'saint', 'monk', 'mayor']);
  for (const id of ['s1', 's2', 's3', 's5', 's6']) killSeat(table, id);
  return {
    id: 'table-evil',
    title: 'Evil wins when two are left',
    line: 'The Demon and one other',
    team: 'demon',
    say,
    scene: still(look(table, { sky: 'night', known: ['s0'], lit: ['s0'] })),
  };
};

/** For people who have never played this one: what is different, who is on which side, and how each side wins. */
export function introduction(): Slide[] {
  return [
    {
      id: 'similar',
      title: 'Like Werewolf. Like Mafia.',
      say: 'This works like Werewolf or Mafia: secret roles, somebody who kills at night, and a vote every day. But two things are different.',
      scene: { kind: 'picture', picture: 'similar' },
    },
    {
      id: 'everyone',
      title: 'But here, everyone plays',
      say: 'There are no plain villagers. Every one of you has a character with an ability of its own. And if you die, you are still in the game: you keep talking, and you can still vote.',
      scene: { kind: 'picture', picture: 'everyone' },
    },
    {
      id: 'good',
      title: 'The good side',
      line: 'They have to find the Demon',
      team: 'townsfolk',
      say: 'Townsfolk and Outsiders are the good side. Townsfolk have abilities that help. Outsiders are good as well, but their abilities get in the way. They win together.',
      scene: { kind: 'picture', picture: 'good' },
    },
    goodGoal('There is a Demon among you. Talk to each other, find out who it is, and vote to execute them. As soon as the Demon is dead, good wins.'),
    {
      id: 'evil',
      title: 'The evil side',
      line: 'They have to hide the Demon',
      team: 'demon',
      say: 'Minions and the Demon are the evil side. The Demon kills at night. The Minions have abilities that help the Demon, and they lie for them. They win together, too.',
      scene: { kind: 'picture', picture: 'evil' },
    },
    evilGoal('If only two players are still alive and the Demon is one of them, evil wins. So every wrong execution brings them closer.'),
  ];
}

/** Who would change the numbers. Players can read as much in their guide, and it says nothing about who is really there. */
function exception({ players, listed }: Party): string {
  const [baron, godfather] = [listed.includes('baron'), listed.includes('godfather')];
  if (baron && godfather) return ' A Baron or a Godfather changes these numbers, and I would not tell you.';
  if (baron) {
    // On a short list there may be fewer Outsiders than a Baron would like to add.
    const more = isTableSize(players) ? outsiderCounts(players, ['baron'], new Set(listed))[0]! - baseCounts(players).outsider : 2;
    return more > 0 ? ` A Baron adds ${more === 1 ? 'one Outsider and takes away one' : 'two Outsiders and takes away two'} Townsfolk, and I would not tell you.` : '';
  }
  return godfather ? ' A Godfather adds or takes away one Outsider, and I would not tell you.' : '';
}

const NOBODY_YET: Party = { players: 0, listed: [] };

/**
 * How many of each type there are, for every number of players. The slide marks the column of the table it is shown to. These
 * are the official numbers, and never the ones of the real game: a Baron would be found out before the first night.
 */
export function howMany(party: Party = NOBODY_YET): Slide[] {
  const { players } = party;
  const counts = baseCounts(players);
  const [townsfolk, outsiders, minions, demon] = TEAMS.map((team) => teamCount(team, counts[team]));
  const secret = exception(party);
  return [
    {
      id: 'numbers',
      title: 'How many of each?',
      line: 'It depends on how many play',
      say: isTableSize(players)
        ? `There are ${players} of you. That means ${townsfolk}, ${outsiders}, ${minions} and ${demon}.${secret}`
        : `Look for the number of players, and you see how many Townsfolk, Outsiders and Minions there are. There is always one Demon.${secret}`,
      scene: { kind: 'picture', picture: 'numbers' },
    },
  ];
}

/** The four types of characters: all at once, then one after the other, and finally how many there are of each. */
export function characterTypes(party?: Party): Slide[] {
  return [
    {
      id: 'kinds',
      title: 'Four types of characters',
      say: 'Every character belongs to one of four types. Townsfolk and Outsiders are good. Minions and Demons are evil. So your type already tells you which side you are on.',
      scene: { kind: 'picture', picture: 'kinds' },
    },
    {
      id: 'townsfolk',
      title: 'Townsfolk',
      line: 'Good, with a helpful ability',
      team: 'townsfolk',
      say: 'Most of you are Townsfolk. Some learn something at night, some protect others, and a few can strike themselves. Share what you know, but think about who is listening.',
      scene: { kind: 'picture', picture: 'townsfolk' },
    },
    {
      id: 'outsider',
      title: 'Outsiders',
      line: 'Good, but a burden',
      team: 'outsider',
      say: 'Outsiders are on the good side, too. But their ability makes things harder for their own team. There are never many of them, and in some games there are none.',
      scene: { kind: 'picture', picture: 'outsider' },
    },
    {
      id: 'minion',
      title: 'Minions',
      line: 'Evil, and helping the Demon',
      team: 'minion',
      say: 'Minions are evil, and know who the Demon is. Each has an ability that helps the Demon, and all of them lie. If one is executed, so what? The Demon is still there.',
      scene: { kind: 'picture', picture: 'minion' },
    },
    {
      id: 'demon',
      title: 'The Demon',
      line: 'Evil, and the one to find',
      team: 'demon',
      say: 'There is one Demon, and everything is about them. They kill almost every night, and pretend to be good by day. When they die, good wins. If they last until two are left, evil wins.',
      scene: { kind: 'picture', picture: 'demon' },
    },
    ...howMany(party),
  ];
}

/** What somebody at the table has to do, step by step, with a screen that tells them. */
export function gameplay(): Slide[] {
  const cast: Cast = ['empath', 'monk', 'chef', 'imp', 'poisoner', 'virgin', 'saint'];
  const without = (...dead: string[]) => {
    const game = seatPeople(cast);
    for (const id of dead) killSeat(game, id);
    return game;
  };

  return [
    {
      id: 'join',
      title: 'First, see who you are',
      line: 'And keep it a secret',
      say: 'Scan the code with your phone, tap your name, and read your character. Do not show it to anybody. If you have no phone with you, I show you your character myself.',
      scene: { kind: 'picture', picture: 'join' },
    },
    {
      id: 'sleep',
      title: 'Night: close your eyes',
      line: 'Not a word, no peeking',
      say: 'When the screen says so, close your eyes and be quiet. Keep them closed until I tap your shoulder, or until I wish everybody a good morning.',
      scene: { kind: 'picture', picture: 'sleep', sky: 'night' },
    },
    {
      id: 'learn',
      title: 'Woken? Look at the screen',
      line: 'Then go back to sleep',
      say: 'If I tap your shoulder, open your eyes and look at the screen, or at my phone. It tells you something that only you may know. Nod, and close your eyes again.',
      scene: { kind: 'picture', picture: 'learn', sky: 'night' },
    },
    {
      id: 'point',
      title: 'Or point at somebody',
      line: 'Point, but never speak',
      say: 'Some characters choose a player. Then the screen asks you to point at somebody, and shows whom I understood. Nod if that is right, and close your eyes again.',
      scene: { kind: 'picture', picture: 'point', sky: 'night' },
    },
    {
      id: 'truth',
      title: 'What you see may be false',
      line: 'Nobody will tell you',
      say: 'If you are drunk or poisoned, your ability does not work, and the screen may show you something wrong. I never tell you. So somebody who is wrong is not always lying.',
      scene: { kind: 'picture', picture: 'truth', sky: 'night' },
    },
    {
      id: 'morning',
      title: 'Morning: who has died?',
      line: 'The screen shows it',
      say: 'When I wish you a good morning, everybody opens their eyes. The screen shows who died in the night. It does not say who they were, or who did it.',
      scene: { kind: 'picture', picture: 'morning', sky: 'day' },
    },
    {
      id: 'table-talk',
      title: 'Day: talk in private',
      line: 'Whisper, share, or lie',
      say: 'Now you have time. Get up and talk in pairs or small groups, wherever you like. Tell them who you are and what you know, or lie about it. Evil players certainly will.',
      scene: still(look(without('s5'), { sky: 'day', known: [], talk: ['s0', 's1', 's3', 's4'], links: [{ from: 's0', to: 's1', kind: 'bond' }, { from: 's3', to: 's4', kind: 'bond' }] })),
    },
    {
      id: 'table-meet',
      title: 'Then talk all together',
      line: 'Back at the table',
      say: 'When I call, everybody comes back and sits down. Say out loud what you have found out, and ask each other questions. Whose story does not fit?',
      scene: still(look(without('s5'), { sky: 'day', known: [], talk: ['s0', 's1', 's2', 's3', 's4', 's6'] })),
    },
    {
      id: 'table-nominate',
      title: 'Nominate a suspect',
      line: 'Once a day each',
      say: 'Then I ask for nominations. Say out loud whom you want to execute. Everybody who is alive may nominate one player a day, and nobody can be nominated twice on the same day.',
      scene: still(look(without('s5'), { sky: 'day', known: [], lit: ['s2'], talk: ['s0'], links: point('s0', 's2') })),
    },
    {
      id: 'table-vote',
      title: 'Raise your hand to vote',
      line: 'At least half of the living',
      say: 'If you want this player executed, raise your hand, and keep it up until I have counted it. I go round the table once. With six alive, it takes three votes.',
      scene: still(look(without('s5'), { sky: 'day', known: [], lit: ['s2'], up: ['s0', 's1', 's6'], middle: { number: 3, word: 'of 6' } })),
    },
    {
      id: 'table-execute',
      title: 'Most votes? Executed.',
      line: 'One a day at most',
      say: 'At the end of the day, whoever has the most votes is executed. If two are tied, nobody is. Then you close your eyes, and the next night begins.',
      scene: still(look(without('s5', 's2'), { sky: 'day', known: [], lit: ['s2'], badges: { s2: 'blade' } })),
    },
    {
      id: 'table-dead',
      title: 'Dead? You still play',
      line: 'Keep talking, vote once more',
      say: 'When you die, your ability is gone and you no longer nominate. But you keep talking, you win with your team, and you have one last vote for the rest of the game.',
      scene: still(look(without('s5', 's1'), { sky: 'day', known: [], lit: ['s1', 's5'], talk: ['s1'], up: ['s5'] })),
    },
    goodGoal('Whatever you do, remember what it is for. If you are good, find the Demon and execute them. When the Demon is dead, good wins.'),
    evilGoal('And if you are evil, keep the Demon alive until only two players are left. Then evil wins. Any questions?'),
  ];
}
