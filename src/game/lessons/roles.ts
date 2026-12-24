import { execute } from '../day';
import { becomeDemon, killSeat, placeToken } from '../effects';
import { attackOf } from '../night';
import { roleName, roleOf, teamOf, type Role } from '../roles';
import { alivePlayers, livingNeighbors } from '../seating';
import type { RoleId } from '../types';
import type { Play, Slide } from './scene';
import {
  answerTo,
  arrange,
  askCard,
  chosen,
  holderOf,
  idsOf,
  isEvilSeat,
  look,
  loop,
  nameOf,
  nightTurn,
  pickFor,
  point,
  roleAt,
  seatPeople,
  steps,
  still,
  toldCard,
  type Cast,
  type Turn,
} from './table';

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

/** Everybody is asleep, and then one pair of eyes opens. */
const wake = ({ game, self }: Turn, role: RoleId): Slide => ({
  id: 'table-wake',
  title: `The ${roleName(role)} wakes`,
  say: `Everyone closes their eyes. I wake the ${roleName(role)} quietly, and only they open theirs.`,
  scene: steps([look(game, { sky: 'night', awake: [], known: [] }), look(game, { sky: 'night', awake: [self], known: [self], lit: [self] })]),
});

/** The woken player is asked to point, and the storyteller taps whoever is chosen. */
const ask = (turn: Turn, play: Play, title: string, say: string, hint: string, example: string[]): Slide => ({
  id: 'table-ask',
  title,
  say,
  scene: still(
    look(turn.game, {
      sky: 'night',
      awake: [turn.self],
      known: [turn.self],
      lit: play.picks,
      links: point(turn.self, ...play.picks.filter((id) => id !== turn.self)),
      card: { show: askCard(turn, play.picks), to: turn.self },
    }),
  ),
  pick: pickFor(turn, hint, example),
});

type Show = (play: Play) => Slide[];

// Townsfolk who are shown two players --------------------------------------------------------------

const pair =
  (role: 'washerwoman' | 'librarian' | 'investigator', cast: Cast): Show =>
  (play) => {
    const turn = nightTurn(seatPeople(arrange(cast, play.seed)), role, 1);
    const { game, self } = turn;
    const answer = answerTo(turn, [], play.seed);
    const real = answer.targets.find((id) => roleAt(game, id) === answer.role)!;
    const other = answer.targets.find((id) => id !== real)!;
    const what = roleName(answer.role!);
    return [
      wake(turn, role),
      {
        id: 'table-see',
        title: 'They see two players',
        say: `One of the two is the ${what}. The ${roleName(role)} is not told which.${role === 'librarian' ? ' With no Outsiders in the game, they see a zero instead.' : ''}`,
        scene: still(look(game, { sky: 'night', awake: [self], known: [self], lit: answer.targets, links: point(self, ...answer.targets), card: { show: toldCard(turn, answer), to: self } })),
        again: true,
      },
      {
        id: 'table-truth',
        title: `It is ${nameOf(game, real)}. But who knows?`,
        say: `${nameOf(game, real)} is the ${what}, and ${nameOf(game, other)} is the ${roleName(roleAt(game, other))}. By day the ${roleName(role)} talks to both of them and tries to work it out.`,
        scene: still(look(game, { sky: 'day', known: [self, ...answer.targets], lit: [real], talk: [self], links: point(self, ...answer.targets) })),
        again: true,
      },
    ];
  };

// Townsfolk who are shown a number -----------------------------------------------------------------

/** A number means more once a second and a third table have shown another one. */
const inTurn = (casts: Cast[], seed: number): Cast => casts[(seed - 1) % casts.length]!;

const CHEF: Cast[] = [
  ['chef', 'monk', 'poisoner', 'imp', 'empath', 'virgin', 'soldier', 'spy'],
  ['chef', 'poisoner', 'monk', 'imp', 'empath', 'spy', 'virgin', 'soldier'],
  ['chef', 'monk', 'empath', 'poisoner', 'imp', 'spy', 'virgin', 'soldier'],
];

const chef: Show = (play) => {
  const turn = nightTurn(seatPeople(inTurn(CHEF, play.seed)), 'chef', 1);
  const { game, self } = turn;
  const answer = answerTo(turn, [], play.seed);
  const count = answer.number!;
  const ids = idsOf(game);
  const pairs = ids.map((id, i): [string, string] => [id, ids[(i + 1) % ids.length]!]).filter(([a, b]) => isEvilSeat(game, a) && isEvilSeat(game, b));
  return [
    wake(turn, 'chef'),
    {
      id: 'table-see',
      title: 'They see one number',
      say: 'I show the Chef how many pairs of evil players sit side by side. Only the number, never who.',
      scene: still(look(game, { sky: 'night', awake: [self], known: [self], card: { show: toldCard(turn, answer), to: self } })),
      again: true,
    },
    {
      id: 'table-truth',
      title: ['No evil pairs', 'One evil pair', 'Two evil pairs'][count]!,
      say: count === 0 ? 'The evil players all have good neighbors, so the number is zero.' : 'These evil players are neighbors. Three in a row would count as two pairs.',
      scene: still(
        look(game, {
          sky: 'day',
          lit: pairs.flat(),
          links: pairs.map(([from, to]) => ({ from, to, kind: 'bond' })),
          middle: { number: count },
        }),
      ),
      again: true,
    },
  ];
};

const EMPATH: Cast[] = [
  ['empath', 'poisoner', 'monk', 'imp', 'chef', 'saint', 'virgin'],
  ['empath', 'chef', 'poisoner', 'saint', 'imp', 'virgin', 'monk'],
  ['empath', 'imp', 'chef', 'saint', 'monk', 'virgin', 'poisoner'],
];

const empath: Show = (play) => {
  const cast = inTurn(EMPATH, play.seed);
  const turn = nightTurn(seatPeople(cast), 'empath', 1);
  const { game, self } = turn;
  const near = livingNeighbors(game, self).map((s) => s.id);
  const answer = answerTo(turn, [], play.seed);

  // The night after, one of the two neighbors is dead.
  const later = seatPeople(cast);
  const gone = near[1]!;
  killSeat(later, gone);
  const next = nightTurn(later, 'empath', 2);
  const nextNear = livingNeighbors(later, self).map((s) => s.id);
  const nextAnswer = answerTo(next, [], play.seed);
  return [
    wake(turn, 'empath'),
    {
      id: 'table-see',
      title: 'How many evil neighbors?',
      say: 'Every night the Empath sees a number: how many of the two players next to them are evil. It can be zero, one or two.',
      scene: still(look(game, { sky: 'night', awake: [self], known: [self], lit: near, links: point(self, ...near), card: { show: toldCard(turn, answer), to: self } })),
      again: true,
    },
    {
      id: 'table-truth',
      title: ['Both are good', 'One of them is evil', 'Both are evil'][answer.number!]!,
      say: 'They are only told the number. Which neighbor it is, they have to find out.',
      scene: still(look(game, { sky: 'day', known: [self, ...near], lit: near.filter((id) => isEvilSeat(game, id)), links: point(self, ...near), middle: { number: answer.number! } })),
      again: true,
    },
    {
      id: 'table-next',
      title: 'Dead neighbors are skipped',
      say: `${nameOf(later, gone)} is dead now, so the Empath feels past them to the next living player.`,
      scene: still(look(later, { sky: 'night', awake: [self], known: [self, ...nextNear], lit: nextNear, links: point(self, ...nextNear), card: { show: toldCard(next, nextAnswer), to: self } })),
    },
  ];
};

// Characters who choose ----------------------------------------------------------------------------

const fortuneteller: Show = (play) => {
  const game = seatPeople(['fortuneteller', 'monk', 'imp', 'chef', 'spy', 'virgin', 'mayor']);
  const herring = holderOf(game, 'chef');
  placeToken(game, herring, 'herring', 'fortuneteller');
  const turn = nightTurn(game, 'fortuneteller', 1);
  const { self } = turn;
  const demon = holderOf(game, 'imp');
  const example = [demon, holderOf(game, 'virgin')];
  const targets = chosen(play, example);
  const answer = answerTo(turn, targets, play.seed);
  const hit = targets.includes(demon);
  return [
    wake(turn, 'fortuneteller'),
    ask(turn, play, 'They point at two players', 'The Fortune Teller points at any two players. They may even point at themselves.', 'Tap two players', example),
    {
      id: 'table-see',
      title: answer.yes ? 'The answer is yes' : 'The answer is no',
      say: 'Yes means that one of the two is the Demon. They are not told which.',
      scene: still(look(game, { sky: 'night', awake: [self], known: [self], lit: targets, links: point(self, ...targets.filter((id) => id !== self)), card: { show: toldCard(turn, answer), to: self } })),
    },
    {
      id: 'table-truth',
      title: hit ? `${nameOf(game, demon)} is the Demon` : answer.yes ? 'A false alarm' : 'Neither is the Demon',
      say: hit ? 'So the yes was right. Now they have to find out which of the two it was.' : answer.yes ? 'Neither of them is the Demon, and still the answer was yes. The next slide explains why.' : 'A no is worth a lot: two players who are probably not the Demon.',
      scene: still(look(game, { sky: 'day', known: [self, ...targets], lit: hit ? [demon] : targets, links: point(self, ...targets.filter((id) => id !== self)) })),
    },
    {
      id: 'table-herring',
      title: 'One good player is a decoy',
      say: `Before the game I secretly pick one good player who always gives a yes. Here it is ${nameOf(game, herring)}. So one yes proves nothing.`,
      scene: loop([
        look(game, { sky: 'night', known: [self, herring], lit: [herring], badges: { [herring]: 'fish' } }),
        look(game, { sky: 'night', known: [self, herring], as: { [herring]: 'imp' }, lit: [herring], badges: { [herring]: 'fish' } }),
      ]),
    },
  ];
};

const undertaker: Show = (play) => {
  // Nobody here ends the game by being executed: no Saint, and a Scarlet Woman in case it is the Demon.
  const cast: Cast = ['undertaker', 'butler', 'poisoner', 'monk', 'imp', 'chef', 'scarletwoman'];
  const before = seatPeople(cast);
  const example = [holderOf(before, 'poisoner')];
  const [executed] = chosen(play, example) as [string];
  const game = seatPeople(cast);
  game.stage = 'day';
  execute(game, executed, 'vote');
  const turn = nightTurn(game, 'undertaker', 2);
  const { self } = turn;
  const answer = answerTo(turn, [], play.seed);
  return [
    {
      id: 'table-day',
      title: 'Somebody is executed',
      say: 'The town has voted, and this player dies.',
      scene: still(look(before, { sky: 'day', known: [self], lit: play.picks, badges: Object.fromEntries(play.picks.map((id) => [id, 'blade'])) })),
      pick: { count: 1, blocked: [self], hint: 'Tap who is executed', example },
    },
    wake(turn, 'undertaker'),
    {
      id: 'table-see',
      title: 'They learn who it was',
      say: `The Undertaker sees the character of the player who was executed. Players who die at night do not count.`,
      scene: still(look(game, { sky: 'night', awake: [self], known: [self, executed], lit: [executed], badges: { [executed]: 'blade' }, links: point(self, executed), card: { show: toldCard(turn, answer), to: self } })),
    },
  ];
};

const monk: Show = (play) => {
  const turn = nightTurn(seatPeople(['monk', 'empath', 'spy', 'chef', 'imp', 'virgin', 'saint']), 'monk', 2);
  const { game, self } = turn;
  const example = [holderOf(game, 'empath')];
  const [target] = chosen(play, example) as [string];
  const demon = holderOf(game, 'imp');
  const wrong = target === demon;
  const victim = wrong ? holderOf(game, 'empath') : target;
  const after = seatPeople(['monk', 'empath', 'spy', 'chef', 'imp', 'virgin', 'saint']);
  if (wrong) killSeat(after, victim);
  return [
    wake(turn, 'monk'),
    ask(turn, play, 'They protect one player', 'The Monk points at anybody except themselves.', 'Tap who is protected', example),
    {
      id: 'table-attack',
      title: wrong ? 'The Demon attacks another' : 'The Demon attacks them',
      say: wrong ? 'The Monk cannot know, but they protected the Demon. Everybody else is still in danger.' : 'Later that night the Demon wakes and chooses the same player. The attack bounces off.',
      scene: still(look(game, { sky: 'night', awake: [demon], known: [self, demon, target], lit: [victim], badges: { [target]: 'shield' }, links: [{ from: demon, to: victim, kind: 'kill', ...(wrong ? {} : { stopped: true }) }] })),
    },
    {
      id: 'table-morning',
      title: wrong ? `${nameOf(game, victim)} is dead` : 'Nobody died',
      say: wrong ? 'The Demon may attack anyone who is not protected.' : 'In the morning nobody is dead. Nobody is told why, but the Monk has an idea.',
      scene: still(look(after, { sky: 'day', known: [self, demon, target], lit: [victim], middle: { icon: 'sun' } })),
    },
  ];
};

const ravenkeeper: Show = (play) => {
  const cast: Cast = ['ravenkeeper', 'monk', 'imp', 'chef', 'saint', 'poisoner', 'empath'];
  const before = seatPeople(cast);
  const demon = holderOf(before, 'imp');
  const game = seatPeople(cast);
  game.stage = 'night';
  killSeat(game, 's0');
  const turn = nightTurn(game, 'ravenkeeper', 2);
  const { self } = turn;
  const example = [holderOf(game, 'poisoner')];
  const targets = chosen(play, example);
  const answer = answerTo(turn, targets, play.seed);
  return [
    {
      id: 'table-attack',
      title: 'Killed by the Demon',
      say: 'As long as they live, nothing happens. But when the Demon kills them at night, I wake them one last time.',
      scene: steps([
        look(before, { sky: 'night', awake: [], known: [self] }),
        look(before, { sky: 'night', awake: [demon], known: [self, demon], lit: [self], links: [{ from: demon, to: self, kind: 'kill' }] }),
        look(game, { sky: 'night', awake: [demon], known: [self, demon], lit: [self] }),
      ]),
    },
    ask(turn, play, 'Now they choose a player', 'Although they are dead, the Ravenkeeper wakes and points at anybody.', 'Tap one player', example),
    {
      id: 'table-see',
      title: 'They learn that character',
      say: 'They see exactly who that player is, and can tell the town in the morning. The dead may talk.',
      scene: still(look(game, { sky: 'night', awake: [self], known: [self, ...targets], lit: targets, links: point(self, ...targets.filter((id) => id !== self)), card: { show: toldCard(turn, answer), to: self } })),
    },
  ];
};

const butler: Show = (play) => {
  const turn = nightTurn(seatPeople(['butler', 'chef', 'imp', 'monk', 'poisoner', 'virgin', 'empath']), 'butler', 1);
  const { game, self } = turn;
  const example = [holderOf(game, 'monk')];
  const [master] = chosen(play, example) as [string];
  const others = idsOf(game).filter((id) => id !== self && id !== master);
  const day = (up: string[], down: string[]) => still(look(game, { sky: 'day', known: [self], lit: [master], up, down, links: [{ from: self, to: master, kind: 'bond' }] }));
  return [
    wake(turn, 'butler'),
    ask(turn, play, 'They choose a master', 'Every night the Butler points at somebody else: their master for the next day.', 'Tap the master', example),
    {
      id: 'table-up',
      title: 'They vote with the master',
      say: `${nameOf(game, master)} is the master. When their hand is up, the Butler may vote as well.`,
      scene: day([master, self, others[0]!], []),
    },
    {
      id: 'table-down',
      title: 'No master, no vote',
      say: 'When the master does not vote, the Butler must not either.',
      scene: day([others[0]!, others[2]!], [self, master]),
    },
  ];
};

/** What a poisoned night means for the character it hits. */
const POISONED: Partial<Record<RoleId, { title: string; say: string }>> = {
  empath: { title: 'The Empath gets it wrong', say: 'I show them a number that is not true. They are never told that they are poisoned.' },
  fortuneteller: { title: 'The answer is wrong', say: 'A yes can be a no tonight, and a no can be a yes. They are never told that they are poisoned.' },
  monk: { title: 'The Monk protects nobody', say: 'They choose somebody as always, but the Demon can kill that player anyway.' },
  soldier: { title: 'The Soldier can die now', say: 'The Soldier is only safe while their ability works.' },
  virgin: { title: 'The Virgin is powerless', say: 'If somebody nominates the Virgin today, nothing happens, and it will not work later either.' },
  imp: { title: 'The Demon fails tonight', say: 'Poisoning your own Demon is a mistake: their attack does nothing.' },
};

const poisoner: Show = (play) => {
  const turn = nightTurn(seatPeople(['poisoner', 'empath', 'monk', 'soldier', 'fortuneteller', 'imp', 'virgin']), 'poisoner', 2);
  const { game, self } = turn;
  const example = [holderOf(game, 'empath')];
  const free = chosen(play, example)[0]!;
  const after = seatPeople(['poisoner', 'empath', 'monk', 'soldier', 'fortuneteller', 'imp', 'virgin']);
  placeToken(after, free, 'poisoned', 'poisoner');
  const role = roleAt(game, free);
  const fate = POISONED[role]!;
  const told = (() => {
    if (role !== 'empath' && role !== 'fortuneteller') return null;
    const victim = nightTurn(after, role, 2);
    const chose = role === 'fortuneteller' ? [holderOf(after, 'imp'), holderOf(after, 'monk')] : [];
    // Whoever they ask about is shown to everybody else, so that the mistake is there to see.
    const targets = role === 'empath' ? livingNeighbors(after, free).map((s) => s.id) : chose;
    return { targets, card: { show: toldCard(victim, answerTo(victim, chose, play.seed)), to: free } };
  })();
  return [
    wake(turn, 'poisoner'),
    {
      ...ask(turn, play, 'They poison one player', 'The Poisoner points at a player. Whoever it is, their ability stops working.', 'Tap who is poisoned', example),
      // Poisoning yourself is allowed, but it would only confuse here.
      pick: { count: 1, blocked: [self], hint: 'Tap who is poisoned', example },
    },
    {
      id: 'table-effect',
      title: fate.title,
      say: fate.say,
      scene: still(
        look(after, {
          sky: 'night',
          awake: told ? [free] : [],
          known: [self, free, ...(told?.targets ?? [])],
          lit: [free],
          weak: [free],
          badges: { [free]: 'drop' },
          links: told ? point(free, ...told.targets) : [],
          ...(told ? { card: told.card } : {}),
        }),
      ),
    },
    {
      id: 'table-day',
      title: 'It lasts until evening',
      say: 'The poison works for the night and the whole next day. Then the Poisoner chooses again.',
      scene: still(look(after, { sky: 'day', known: [self, free], lit: [free], weak: [free], badges: { [free]: 'drop' }, middle: { icon: 'sun' } })),
    },
  ];
};

const spy: Show = () => {
  const turn = nightTurn(seatPeople(['spy', 'chef', 'monk', 'imp', 'empath', 'saint', 'virgin']), 'spy', 1);
  const { game, self } = turn;
  return [
    wake(turn, 'spy'),
    {
      id: 'table-see',
      title: 'They see everything',
      say: 'Every night the Spy looks into the Grimoire. That is my book: it shows who everybody is.',
      scene: still(look(game, { sky: 'night', awake: [self], known: 'all', card: { show: { kind: 'grimoire' }, to: self } })),
    },
    {
      id: 'table-looks',
      title: 'And they can look good',
      say: 'When somebody checks the Spy, I may let them look like a Townsfolk or an Outsider.',
      scene: loop([look(game, { sky: 'day', known: [self], lit: [self] }), look(game, { sky: 'day', known: [self], as: { [self]: 'washerwoman' }, lit: [self] })]),
    },
  ];
};

const imp: Show = (play) => {
  const cast: Cast = ['imp', 'chef', 'soldier', 'poisoner', 'monk', 'mayor', 'virgin'];
  const turn = nightTurn(seatPeople(cast), 'imp', 2);
  const { game, self } = turn;
  const example = [holderOf(game, 'monk')];
  const [target] = chosen(play, example) as [string];
  const answer = answerTo(turn, [target], play.seed);
  const attack = attackOf(game, turn.step, answer)!;
  const after = seatPeople(cast);
  const victim = attack.kind === 'mayor' && answer.bounce ? answer.bounce : target;
  let title = `${nameOf(game, victim)} is dead`;
  let line: string | undefined;
  let say = 'In the morning I say who died, but never why, and never who they were.';
  const lit = [victim];
  if (attack.kind === 'none') {
    title = 'Nobody died';
    line = 'The Demon cannot kill the Soldier';
    say = 'The attack failed, because this is the Soldier. The Monk could have protected somebody too.';
  } else if (attack.kind === 'passes') {
    const heir = answer.heir!;
    killSeat(after, self);
    becomeDemon(after, heir);
    title = 'A Minion becomes the Demon';
    line = 'The Demon chose themselves';
    say = `The Imp dies, and ${nameOf(game, heir)} is the new Imp. The game goes on.`;
    lit.splice(0, 1, heir);
  } else {
    killSeat(after, victim);
    if (victim !== target) {
      line = 'The Mayor got lucky';
      say = 'When the Demon attacks the Mayor, I may let somebody else die instead.';
    }
  }
  return [
    wake(turn, 'imp'),
    ask(turn, play, 'They choose who dies', 'Every night except the first, the Imp points at a player. They may even point at themselves.', 'Tap who is attacked', example),
    {
      id: 'table-morning',
      title,
      ...(line ? { line } : {}),
      say,
      scene: still(look(after, { sky: 'day', known: [self, target, victim, ...lit], lit, ...(attack.kind === 'none' ? { badges: { [target]: 'shield' } } : {}), middle: { icon: 'sun' } })),
    },
  ];
};

// Characters who act by day, or just are who they are ------------------------------------------------

const virgin: Show = (play) => {
  const cast: Cast = ['virgin', 'chef', 'imp', 'monk', 'poisoner', 'butler', 'empath'];
  const before = seatPeople(cast);
  const example = [holderOf(before, 'chef')];
  const [by] = chosen(play, example) as [string];
  const trap = teamOf(roleAt(before, by)) === 'townsfolk';
  const after = seatPeople(cast);
  after.stage = 'day';
  if (trap) execute(after, by, 'virgin');
  return [
    {
      id: 'table-day',
      title: 'The Virgin is nominated',
      say: 'Watch what happens the first time somebody nominates the Virgin.',
      scene: still(look(before, { sky: 'day', known: ['s0'], lit: ['s0'], links: play.picks.length > 0 ? point(by, 's0') : [] })),
      pick: { count: 1, blocked: ['s0'], hint: 'Tap who nominates', example },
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

const slayer: Show = (play) => {
  const cast: Cast = ['slayer', 'monk', 'imp', 'chef', 'poisoner', 'saint', 'empath'];
  const before = seatPeople(cast);
  const example = [holderOf(before, 'imp')];
  const [target] = chosen(play, example) as [string];
  const hit = roleAt(before, target) === 'imp';
  const after = seatPeople(cast);
  after.stage = 'day';
  if (hit) killSeat(after, target);
  return [
    {
      id: 'table-day',
      title: 'One shot per game',
      say: 'At any time by day the Slayer says out loud who they shoot. Anybody may pretend to be the Slayer.',
      scene: still(look(before, { sky: 'day', known: ['s0'], lit: ['s0', ...play.picks], links: play.picks.map((to) => ({ from: 's0', to, kind: 'kill' })) })),
      pick: { count: 1, blocked: ['s0'], hint: 'Tap the target', example },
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

const drunk: Show = (play) => {
  const cast: Cast = [['drunk', 'empath'], 'poisoner', 'monk', 'imp', 'chef', 'saint', 'virgin'];
  const turn = nightTurn(seatPeople(cast), 'empath', 1);
  const { game, self } = turn;
  const near = livingNeighbors(game, self).map((s) => s.id);
  const answer = answerTo(turn, [], play.seed);
  return [
    {
      id: 'table-belief',
      title: 'Told they are the Empath',
      say: 'The Drunk never sees the word Drunk. I show them a Townsfolk, and they believe it. It can be any Townsfolk.',
      scene: still(look(game, { sky: 'night', awake: [self], known: [self], as: { [self]: 'empath' }, lit: [self], card: { show: { kind: 'role', lead: 'You are the', role: 'empath', own: true }, to: self } })),
    },
    {
      id: 'table-see',
      title: 'They wake like an Empath',
      say: 'I wake them and show them something, just like the real one. But it may be wrong.',
      scene: still(look(game, { sky: 'night', awake: [self], known: [self, ...near], as: { [self]: 'empath' }, lit: near, links: point(self, ...near), card: { show: toldCard(turn, answer), to: self } })),
    },
    {
      id: 'table-truth',
      title: 'Nobody ever tells them',
      say: 'If what you learn makes no sense, you may be the Drunk.',
      scene: loop([look(game, { sky: 'day', known: [self], as: { [self]: 'empath' }, lit: [self] }), look(game, { sky: 'day', known: [self], lit: [self], weak: [self] })]),
    },
  ];
};

const recluse: Show = () => {
  const cast: Cast = ['recluse', 'empath', 'monk', 'imp', 'chef', 'poisoner', 'virgin'];
  const turn = nightTurn(seatPeople(cast), 'empath', 1);
  const { game, self } = turn;
  const near = livingNeighbors(game, self).map((s) => s.id);
  const answer = answerTo(turn, [], 1, { recluse: true });
  return [
    {
      id: 'table-looks',
      title: 'Good, but may look evil',
      say: 'The Recluse is on the good team. But when somebody checks them, I may let them look like a Minion or the Demon.',
      scene: loop([look(game, { sky: 'day', known: ['s0'], lit: ['s0'] }), look(game, { sky: 'day', known: ['s0'], as: { s0: 'imp' }, lit: ['s0'] })]),
    },
    {
      id: 'table-see',
      title: 'The Empath counts them',
      say: 'Both neighbors of this Empath are good. And still they see a one, because of the Recluse.',
      scene: still(look(game, { sky: 'night', awake: [self], known: [self, ...near], lit: near, links: point(self, ...near), card: { show: toldCard(turn, answer), to: self } })),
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

const scarletwoman: Show = () => {
  const cast: Cast = ['scarletwoman', 'chef', 'imp', 'monk', 'empath', 'virgin', 'saint'];
  const before = seatPeople(cast);
  const demon = holderOf(before, 'imp');
  const after = seatPeople(cast);
  after.stage = 'day';
  execute(after, demon, 'vote');
  return [
    {
      id: 'table-day',
      title: 'The Demon is executed',
      say: 'The town has found the Demon. Usually good would win now.',
      scene: still(look(before, { sky: 'day', known: ['s0', demon], lit: [demon], badges: { [demon]: 'blade' } })),
    },
    {
      id: 'table-night',
      title: 'But somebody takes over',
      say: 'With five or more players alive, they become the new Demon. That night I tell them.',
      scene: steps([
        look(after, { sky: 'night', awake: ['s0'], known: ['s0', demon], as: { s0: 'scarletwoman' }, lit: ['s0'] }),
        look(after, { sky: 'night', awake: ['s0'], known: ['s0', demon], lit: ['s0'], card: { show: { kind: 'role', lead: 'You are now the', role: 'imp', own: true }, to: 's0' } }),
      ]),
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

const SHOWS: Record<RoleId, Show> = {
  washerwoman: pair('washerwoman', ['washerwoman', 'chef', 'poisoner', 'empath', 'saint', 'imp', 'monk']),
  librarian: pair('librarian', ['librarian', 'chef', 'saint', 'poisoner', 'monk', 'butler', 'imp']),
  investigator: pair('investigator', ['investigator', 'monk', 'poisoner', 'chef', 'saint', 'imp', 'empath']),
  chef,
  empath,
  fortuneteller,
  undertaker,
  monk,
  ravenkeeper,
  virgin,
  slayer,
  soldier,
  mayor,
  butler,
  drunk,
  recluse,
  saint,
  poisoner,
  spy,
  scarletwoman,
  baron,
  imp,
};

/** Characters who do something at night, so that the storyteller can play their turn through. */
export const NIGHT_ROLES: readonly RoleId[] = [
  'washerwoman',
  'librarian',
  'investigator',
  'chef',
  'empath',
  'fortuneteller',
  'undertaker',
  'monk',
  'ravenkeeper',
  'butler',
  'poisoner',
  'spy',
  'imp',
];

export const roleSlides = (role: RoleId, play: Play): Slide[] => [meet(role), ...SHOWS[role](play)];

