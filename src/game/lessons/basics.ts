import { killSeat } from '../effects';
import type { Slide } from './scene';
import { darkLoop, holderOf, idsOf, look, loop, point, seatPeople, steps, still } from './table';

/** For people who have never played. In this order, and about as much as anybody can take in before the first game. */
export function introduction(): Slide[] {
  // All seven good ones are Townsfolk. A second shade of blue would only raise a question that comes later.
  const many = seatPeople(['chef', 'poisoner', 'empath', 'monk', 'imp', 'virgin', 'soldier', 'spy', 'mayor', 'slayer']);
  const evil = ['s1', 's4', 's7'];
  const bonds = [
    { from: 's1', to: 's4', kind: 'bond' },
    { from: 's4', to: 's7', kind: 'bond' },
    { from: 's7', to: 's1', kind: 'bond' },
  ] as const;

  return [
    {
      id: 'similar',
      title: 'Like Werewolf. Like Mafia.',
      say: 'Who has played Werewolf or Mafia? Then you know half of this already: secret roles, a killer among us, and a vote every day.',
      scene: { kind: 'picture', picture: 'similar' },
    },
    {
      id: 'everyone',
      title: 'But here, everyone plays',
      say: 'There are no plain villagers. Every one of you gets a character with an ability of its own. And if you die, you are still in the game: you keep talking, and you can still vote once more.',
      scene: { kind: 'picture', picture: 'everyone' },
    },
    // One thing at a time: first the few who are connected, and then the many who are not.
    {
      id: 'evil-knows',
      title: 'Evil knows each other',
      say: 'There are two teams, good and evil. Only a few of you are evil, and they know each other from the first night.',
      scene: steps(
        [
          look(many, { sky: 'night', awake: [], known: [], line: { text: 'Two teams, good and evil' } }),
          look(many, { sky: 'night', awake: evil, known: evil, lit: evil, links: [...bonds], line: { text: 'Only a few, but a team', team: 'demon' }, middle: { number: 3, team: 'demon' } }),
        ],
        2400,
      ),
    },
    {
      id: 'good-many',
      title: 'Good is the majority',
      line: 'But they know nobody',
      team: 'townsfolk',
      say: 'Most of you are good. But you do not know who else is, so anybody who says that they are on your side may be lying.',
      scene: still(look(many, { sky: 'night', awake: [], known: [], teams: true, lit: idsOf(many).filter((id) => !evil.includes(id)), middle: { number: 7, team: 'townsfolk' } })),
    },
    {
      id: 'kinds',
      title: 'Four kinds of characters',
      say: 'Good players are Townsfolk, who have helpful abilities, or Outsiders, who make life harder for their own team. Evil players are Minions, who help the Demon, and the Demon, who kills at night.',
      scene: { kind: 'picture', picture: 'kinds' },
    },
    {
      id: 'good',
      title: 'Vote, and execute the Demon',
      line: 'The goal of good',
      team: 'townsfolk',
      say: 'If you are good, talk to each other, find out who the Demon is, and vote to execute them. When the Demon dies, good wins.',
      scene: goodWins(),
    },
    {
      id: 'evil',
      title: 'Kill until two are left',
      line: 'The goal of evil',
      team: 'demon',
      say: 'If you are evil, stay hidden. The Demon kills almost every night, and the town executes the wrong people by day. When only two players are alive, the Demon and one other, evil wins.',
      scene: evilWins(),
    },
  ];
}

function goodWins() {
  const cast = ['empath', 'monk', 'chef', 'imp', 'poisoner', 'virgin', 'saint'] as const;
  const before = seatPeople(cast);
  const demon = holderOf(before, 'imp');
  const after = seatPeople(cast);
  killSeat(after, demon);
  const voters = ['s5', 's6', 's0', 's1'];
  return loop(
    [
      look(before, { sky: 'day', known: [], talk: ['s0', 's2'] }),
      look(before, { sky: 'day', known: [], lit: [demon], links: point('s0', demon) }),
      ...voters.map((_, i) => look(before, { sky: 'day', known: [], lit: [demon], up: voters.slice(0, i + 1), middle: { number: i + 1 } })),
      look(after, { sky: 'day', known: [demon], lit: [demon], badges: { [demon]: 'blade' }, middle: { word: 'Good wins', team: 'townsfolk' } }),
      look(after, { sky: 'day', known: [demon], lit: [demon], badges: { [demon]: 'blade' }, middle: { word: 'Good wins', team: 'townsfolk' } }),
      look(after, { sky: 'day', known: [demon], lit: [demon], badges: { [demon]: 'blade' }, middle: { word: 'Good wins', team: 'townsfolk' } }),
    ],
    1100,
  );
}

function evilWins() {
  const cast = ['imp', 'empath', 'chef', 'virgin', 'saint', 'monk', 'mayor'] as const;
  const views = [];
  const game = seatPeople(cast);
  views.push(look(game, { sky: 'day', known: [], middle: { number: 7 } }));
  for (const [i, id] of ['s2', 's5', 's3', 's6', 's1'].entries()) {
    const byNight = i % 2 === 0;
    views.push(look(game, byNight ? { sky: 'night', awake: ['s0'], known: ['s0'], lit: [id], links: [{ from: 's0', to: id, kind: 'kill' }] } : { sky: 'day', known: [], lit: [id], badges: { [id]: 'blade' } }));
    killSeat(game, id);
    views.push(look(game, { sky: byNight ? 'night' : 'day', known: [], ...(byNight ? { awake: [] } : {}), middle: { number: 6 - i } }));
  }
  const end = look(game, { sky: 'night', awake: ['s0'], known: ['s0'], lit: ['s0'], middle: { word: 'Evil wins', team: 'demon' } });
  return darkLoop([...views, end, end, end], 1150);
}

/** What happens in a game, in the order it happens. */
export function gameplay(): Slide[] {
  const table = seatPeople(['empath', 'monk', 'imp', 'chef', 'poisoner', 'virgin', 'saint']);
  const ids = idsOf(table);
  const dead = seatPeople(['empath', 'monk', 'imp', 'chef', 'poisoner', 'virgin', 'saint']);
  killSeat(dead, 's5');
  const ghosts = seatPeople(['empath', 'monk', 'imp', 'chef', 'poisoner', 'virgin', 'saint']);
  for (const id of ['s1', 's5']) killSeat(ghosts, id);
  const voters = ['s4', 's5', 's6', 's0'];

  return [
    {
      id: 'secret',
      title: 'Your character is a secret',
      say: 'You will see your character once. Never show it to anybody. But you may say whatever you like about it, true or not.',
      scene: { kind: 'picture', picture: 'secret' },
    },
    {
      id: 'cycle',
      title: 'Night, day, and again',
      say: 'The game goes from night to day and back, until one team has won.',
      scene: { kind: 'picture', picture: 'cycle' },
    },
    {
      id: 'table-night',
      title: 'At night, some wake up',
      line: 'Point. Never speak.',
      say: 'At night everybody closes their eyes. I wake some of you, one at a time. You see something, or you point at somebody. No sounds, please.',
      scene: loop(
        [
          look(table, { sky: 'night', awake: [], known: [] }),
          look(table, { sky: 'night', awake: ['s0'], known: ['s0'], lit: ['s0'], links: point('s0', 's1', 's6'), middle: { number: 1 } }),
          look(table, { sky: 'night', awake: [], known: [] }),
          look(table, { sky: 'night', awake: ['s4'], known: ['s4'], lit: ['s4'], links: point('s4', 's1') }),
        ],
        2000,
      ),
    },
    {
      id: 'table-morning',
      title: 'By morning, someone is dead',
      say: 'The Demon kills at night. When you wake up, I tell you who died, but not who they were.',
      scene: steps(
        [
          look(table, { sky: 'night', awake: ['s2'], known: ['s2'] }),
          look(table, { sky: 'night', awake: ['s2'], known: ['s2'], lit: ['s5'], links: [{ from: 's2', to: 's5', kind: 'kill' }] }),
          look(dead, { sky: 'day', known: [], lit: ['s5'], middle: { icon: 'sun' } }),
        ],
        1900,
      ),
    },
    {
      id: 'table-talk',
      title: 'By day: talk, whisper, lie',
      say: 'Get up and talk to anyone, in a group or in a corner. Compare what you know. Evil players will lie, and good players sometimes should too.',
      scene: loop(
        [
          look(dead, { sky: 'day', known: [], talk: ['s0', 's3'], links: [{ from: 's0', to: 's3', kind: 'bond' }] }),
          look(dead, { sky: 'day', known: [], talk: ['s2', 's6'], links: [{ from: 's2', to: 's6', kind: 'bond' }] }),
          look(dead, { sky: 'day', known: [], talk: ['s1', 's4', 's5'], links: [{ from: 's1', to: 's4', kind: 'bond' }] }),
        ],
        1700,
      ),
    },
    {
      id: 'table-nominate',
      title: 'Nominate who you suspect',
      line: 'Once a day each',
      say: 'Later in the day I ask for nominations. Each living player may nominate one person a day, and nobody can be nominated twice on the same day.',
      scene: loop([look(table, { sky: 'day', known: [] }), look(table, { sky: 'day', known: [], lit: ['s2'], talk: ['s0'], links: point('s0', 's2') }), look(table, { sky: 'day', known: [], lit: ['s2'], talk: ['s0'], links: point('s0', 's2') })], 1500),
    },
    {
      id: 'table-vote',
      title: 'Half the living must agree',
      say: 'I point at each of you in turn. Have your hand up when I get to you, if you want this player executed. With seven alive, it takes four votes.',
      scene: loop(
        [
          look(table, { sky: 'day', known: [], lit: ['s2'], middle: { number: 0, word: 'of 4' } }),
          ...voters.map((_, i) => look(table, { sky: 'day', known: [], lit: ['s2'], up: voters.slice(0, i + 1), middle: { number: i + 1, word: 'of 4' } })),
          look(table, { sky: 'day', known: [], lit: ['s2'], up: voters, middle: { number: 4, word: 'enough', team: 'demon' } }),
        ],
        1000,
      ),
    },
    {
      id: 'table-execute',
      title: 'Most votes? Executed.',
      line: 'One a day at most',
      say: 'At the end of the day, whoever had the most votes is executed. If two are tied, nobody dies. Then the next night begins.',
      scene: loop(
        [
          look(table, { sky: 'day', known: [], lit: ['s3'], badges: { s3: 'blade' } }),
          look(deadAlso(), { sky: 'day', known: [], lit: ['s3'], badges: { s3: 'blade' } }),
        ],
        2600,
      ),
    },
    {
      id: 'table-dead',
      title: 'The dead vote once more',
      say: 'When you die, you no longer nominate and your ability is gone. But you keep talking, you win and lose with your team, and you have one last vote for the rest of the game.',
      scene: loop([look(ghosts, { sky: 'day', known: [], lit: ['s1', 's5'], talk: ['s1', 's5'] }), look(ghosts, { sky: 'day', known: [], lit: ['s5'], up: ['s5'], middle: { number: 1, word: 'last vote' } })], 2200),
    },
    {
      id: 'table-wrong',
      title: 'Some information is wrong',
      line: 'Nobody will tell you',
      say: 'If you are drunk or poisoned, your ability does not work, and what I show you may be false. I never tell you. So if things do not add up, somebody may be lying, or somebody may be mistaken.',
      scene: loop(
        [
          look(table, { sky: 'night', awake: ['s0'], known: ['s0'], lit: ['s0'], middle: { number: 0 } }),
          look(table, { sky: 'night', awake: ['s4'], known: ['s0', 's4'], lit: ['s0'], links: point('s4', 's0'), badges: { s0: 'drop' } }),
          look(table, { sky: 'night', awake: ['s0'], known: ['s0'], lit: ['s0'], weak: ['s0'], badges: { s0: 'drop' }, middle: { number: 2 } }),
        ],
        2300,
      ),
    },
  ];

  function deadAlso() {
    const game = seatPeople(['empath', 'monk', 'imp', 'chef', 'poisoner', 'virgin', 'saint']);
    killSeat(game, ids[3]!);
    return game;
  }
}
