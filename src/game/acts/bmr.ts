import { diedToday, placeToken, resurrect, shieldOf, strike } from '../effects';
import { chance, pick, sample, type Rng } from '../random';
import { falseNumber } from '../readings';
import { isDemon, roleName, teamOf } from '../roles';
import { alivePlayers, can, choseTonight, hasSpent, isAlive, isEvil, isGood, isImpaired, players, seatById, seatName } from '../seating';
import type { Game, RoleId, Seat } from '../types';
import { and, isGift, knownAlive, knownDead, lastNight, namesOf, type Act, type Choice, type Outcome, type Turn } from './act';
import { BMR_DEMONS, livedBecause, livesBecause, lunaticWakes, poIsReady } from './demons';

/** Bad Moon Rising. */

const USED = 'Has used up their ability';
const nothing = (what: string) => (): string => what;

/** What becomes of somebody whom an ability kills, for the storyteller. */
function deathOf(game: Game, id: string, cause: 'ability' | 'assassin' = 'ability'): Outcome {
  const seat = seatById(game, id)!;
  const name = seatName(game, id);
  const shield = shieldOf(game, seat, cause);
  return shield ? { text: `Nobody dies. ${livesBecause(game, id, shield)}` } : { who: name, text: 'dies.' };
}

/** The same for the history, and it happens. */
function kill(game: Game, id: string, cause: 'ability' | 'assassin', say: (line: string) => void, did: string): void {
  const shield = shieldOf(game, seatById(game, id)!, cause);
  say(shield ? `${did} ${seatName(game, id)}. Nobody died: ${livedBecause(shield)}.` : `${did} ${seatName(game, id)}, who died.`);
  strike(game, id, cause);
}

/** Somebody whom the storyteller lets die. Never the Demon, because that would end the game, and nobody who cannot die. */
export const mortals = (game: Game): string[] =>
  alivePlayers(game)
    .filter((s) => !isDemon(s.role) && shieldOf(game, s, 'ability') === null)
    .map((s) => s.id);

const isTownsfolk = (seat: Seat): boolean => seat.role !== null && teamOf(seat.role) === 'townsfolk';
export const outsidersInPlay = (game: Game): RoleId[] => players(game).flatMap((s) => (s.role && teamOf(s.role) === 'outsider' ? [s.role] : []));
export const outsiderDied = (game: Game): boolean =>
  diedToday(game).some((id) => {
    const role = seatById(game, id)?.role;
    return role != null && teamOf(role) === 'outsider';
  });

/** Who has the character that somebody named. */
const holderOf = (game: Game, role: RoleId | null): Seat | undefined => (role ? players(game).find((s) => s.role === role) : undefined);

/** Whether somebody is woken for their own ability tonight. Filled in by `night.ts`, which knows the order of the night. */
export const awake: { tonight: (game: Game, id: string) => boolean } = { tonight: () => false };

const wokenCount = (game: Game, targets: readonly string[]): number => targets.filter((id) => awake.tonight(game, id)).length;

/** Two of three times somebody good, because a drunk Demon makes for a quiet night. */
const whoGetsDrunk = (game: Game, options: readonly string[], rng: Rng): string | null => {
  const good = options.filter((id) => isGood(seatById(game, id)!));
  return pick(good.length > 0 && good.length < options.length && chance(0.7, rng) ? good : [...options], rng) ?? null;
};

/** What it means for somebody to have made themselves drunk. For a Demon who does it with a gift, only the gift is lost. */
const ownDrink = ({ step, self, who }: Turn, then: string): Outcome =>
  isGift(step, self) ? { who, text: `is still the Demon, but loses the ability of the ${roleName(step.role!)} until tomorrow evening. ${then}` } : { who, text: `is drunk until tomorrow evening. ${then}` };

const drunkUntilDusk = ({ game, step, self }: Turn, id: string, source: RoleId): void => placeToken(game, id, 'drunk', source, { void: step.impaired, by: self.id, until: game.cycle + 1 });

export const BMR_ACTS: Partial<Record<RoleId, Act>> = {
  // On the first night only. Later the storyteller lets them die along with their grandchild.
  grandmother: {
    informs: true,
    due: (game, seat) => game.cycle === 1 || (game.night.revived?.includes(seat.id) ?? false) || choseTonight(game, seat),
    fill: ({ game, self, answer }, enabled, rng) => {
      const good = players(game).filter((s) => s.id !== self.id && isGood(s));
      const seat = seatById(game, answer.targets[0]) ?? pick(good, rng);
      if (!seat?.role) return answer;
      const others = [...enabled].filter((id) => id !== seat.role && id !== 'grandmother' && (teamOf(id) === 'townsfolk' || teamOf(id) === 'outsider'));
      return { ...answer, targets: [seat.id], role: answer.truthful ? seat.role : (pick(others, rng) ?? seat.role) };
    },
    cards: ({ answer }) => (answer.role && answer.targets[0] ? [{ kind: 'seats', lead: 'Your grandchild is the', role: answer.role, seats: [answer.targets[0]] }] : []),
    commit: ({ game, step, self, answer }, say) => {
      if (!answer.role || !answer.targets[0]) return;
      placeToken(game, answer.targets[0], 'grandchild', 'grandmother', { void: step.impaired, by: self.id });
      say(`saw their grandchild: ${seatName(game, answer.targets[0])}, the ${roleName(answer.role)}.`);
    },
    skipped: (who) => `${who} does not learn who their grandchild is.`,
    recap: ({ answer }, chosen) => `They were shown their grandchild: ${chosen}, the ${answer.role ? roleName(answer.role) : ''}.`,
    why: ({ game, answer }) => {
      const seat = seatById(game, answer.targets[0]);
      if (!seat?.role || !answer.role) return null;
      const name = seatName(game, seat.id);
      if (isEvil(seat)) return { right: false, text: `${name} is the ${roleName(seat.role)}, and evil.` };
      return answer.role === seat.role ? { right: true, text: `${name} is the ${roleName(seat.role)}, and good.` } : { right: false, text: `Really, ${name} is the ${roleName(seat.role)}.` };
    },
  },

  sailor: {
    choice: (game) => ({ count: 1, lead: 'Choose a living player', blocked: knownDead(game) }),
    ask: 'They point at a living player, or at themselves.',
    decision: ({ self, answer }) => (answer.targets[0] && answer.targets[0] !== self.id ? { label: 'Who is drunk', options: [self.id, answer.targets[0]] } : null),
    fill: ({ game, self, answer }, _, rng) => {
      const target = answer.targets[0];
      return { ...answer, pick: target ? whoGetsDrunk(game, target === self.id ? [self.id] : [self.id, target], rng) : null };
    },
    outcome: (turn) => {
      const { game, step, self, who, answer } = turn;
      if (!answer.pick) return [];
      if (step.impaired) return [{ text: `Nobody else gets drunk, because their ability does not work. ${who} can die like anybody else.` }];
      return answer.pick === self.id
        ? [ownDrink(turn, 'Until then they can die like anybody else.')]
        : [{ who: seatName(game, answer.pick), text: `is drunk until tomorrow evening. ${who} is sober, and cannot die.` }];
    },
    commit: (turn, say) => {
      const { game, answer } = turn;
      if (!answer.targets[0] || !answer.pick) return;
      drunkUntilDusk(turn, answer.pick, 'sailor');
      say(`chose ${seatName(game, answer.targets[0])}. ${turn.step.impaired ? 'It had no effect.' : `${seatName(game, answer.pick)} is drunk.`}`);
    },
    skipped: nothing('Nobody gets drunk because of the Sailor tonight.'),
  },

  chambermaid: {
    informs: true,
    most: 2,
    choice: (game, step) => ({ count: 2, lead: 'Choose two other living players', blocked: [...new Set([...step.seats, ...knownDead(game)])] }),
    ask: 'They point at two living players, but not at themselves.',
    fill: ({ game, answer }, _, rng) => {
      if (answer.targets.length < 2) return { ...answer, number: null };
      const truth = wokenCount(game, answer.targets);
      return { ...answer, number: answer.truthful ? truth : falseNumber(truth, 2, rng) };
    },
    cards: ({ answer }) => (answer.number === null ? [] : [{ kind: 'number', n: answer.number, note: `of the two ${answer.number === 1 ? 'was' : 'were'} woken tonight` }]),
    commit: ({ game, answer }, say) => {
      if (answer.number !== null) say(`chose ${namesOf(game, answer.targets)}, and learned ${answer.number}.`);
    },
    skipped: (who) => `${who} learns nothing tonight.`,
    recap: ({ answer }, chosen) => `${chosen}: they were shown ${answer.number}.`,
    why: ({ game, answer }) => {
      if (answer.targets.length < 2 || answer.number === null) return null;
      const truth = wokenCount(game, answer.targets);
      const woke = answer.targets.filter((id) => awake.tonight(game, id));
      const about =
        woke.length === 0 ? 'Neither of them is woken tonight.' : woke.length === 2 ? 'Both are woken tonight for their own ability.' : `Only ${namesOf(game, woke)} is woken tonight for their own ability.`;
      return answer.number === truth ? { right: true, text: about } : { right: false, text: `The true number is ${truth}. ${about}` };
    },
  },

  exorcist: {
    choice: (game, step) => ({ count: 1, lead: 'Choose who might be the Demon', blocked: lastNight(game, step) }),
    ask: (game, step) => {
      const last = lastNight(game, step)[0];
      return `They point at a player${last ? `, but not at ${seatName(game, last)} again` : ''}.`;
    },
    effect: ({ game, who, answer }, weak) => {
      const seat = seatById(game, answer.targets[0]);
      if (!seat) return null;
      const name = seatName(game, seat.id);
      if (!isDemon(seat.role)) return `${name} is not the Demon, so nothing happens.`;
      return weak ? `${name} is the ${roleName(seat.role)}. But ${weak}, so nothing happens.` : `${name} is the ${roleName(seat.role)}. They learn that ${who} is the Exorcist, and do not act tonight.`;
    },
    commit: ({ game, step, self, answer }, say) => {
      if (!answer.targets[0]) return;
      placeToken(game, answer.targets[0], 'exorcised', 'exorcist', { void: step.impaired, by: self.id, until: game.cycle + 1 });
      say(`chose ${namesOf(game, answer.targets)}.`);
    },
    skipped: nothing('The Demon acts as usual tonight.'),
  },

  innkeeper: {
    choice: () => ({ count: 2, lead: 'Choose two players to protect', blocked: [] }),
    ask: 'They point at two players to protect. They may be one of them.',
    decision: ({ answer }) => (answer.targets.length === 2 ? { label: 'Who is drunk', options: [...answer.targets] } : null),
    fill: ({ game, answer }, _, rng) => ({ ...answer, pick: answer.targets.length === 2 ? whoGetsDrunk(game, answer.targets, rng) : null }),
    outcome: (turn) => {
      const { game, step, self, who, answer } = turn;
      if (answer.targets.length < 2 || !answer.pick) return [];
      const names = namesOf(game, answer.targets);
      if (step.impaired) return [{ text: `Nobody is protected, and nobody gets drunk, because the ability of ${who} does not work.` }];
      if (answer.pick === self.id) return [ownDrink(turn, 'That is why nobody is protected.')];
      return [
        { who: names, text: 'cannot die tonight.' },
        { who: seatName(game, answer.pick), text: 'is drunk until tomorrow evening.' },
      ];
    },
    commit: (turn, say) => {
      const { game, step, self, answer } = turn;
      if (answer.targets.length < 2 || !answer.pick) return;
      for (const id of answer.targets) placeToken(game, id, 'safe', 'innkeeper', { void: step.impaired, by: self.id });
      drunkUntilDusk(turn, answer.pick, 'innkeeper');
      say(`protected ${namesOf(game, answer.targets)}. ${step.impaired ? 'It had no effect.' : `${seatName(game, answer.pick)} is drunk.`}`);
    },
    skipped: nothing('Nobody is protected tonight.'),
  },

  gambler: {
    choice: () => ({ count: 1, lead: 'Choose a player', blocked: [], guess: 'Who are they?' }),
    ask: 'They point at a player, and then at a character.',
    tap: 'They point at a player, and then tap a character on this phone.',
    outcome: ({ game, step, self, who, answer }) => {
      const seat = seatById(game, answer.targets[0]);
      if (!seat?.role || !answer.role) return [];
      const name = seatName(game, seat.id);
      if (answer.role === seat.role) return [{ who: name, text: `is the ${roleName(seat.role)}. That is right, so nothing happens.` }];
      const wrong = { who: name, text: `is really the ${roleName(seat.role)}.` };
      return step.impaired ? [wrong, { text: `But the ability of ${who} does not work, so nobody dies.` }] : [wrong, deathOf(game, self.id)];
    },
    commit: ({ game, step, self, answer }, say) => {
      const seat = seatById(game, answer.targets[0]);
      if (!seat || !answer.role) return;
      const right = answer.role === seat.role;
      const shield = shieldOf(game, self, 'ability');
      const dies = !right && !step.impaired && !shield;
      say(`guessed that ${seatName(game, seat.id)} is the ${roleName(answer.role)}. ${right ? 'That was right.' : `That was wrong, ${dies ? 'and they died' : `but they lived${shield && !step.impaired ? `: ${livedBecause(shield)}` : ''}`}.`}`);
      if (!right && !step.impaired) strike(game, self.id, 'ability');
    },
    skipped: (who) => `${who} does not guess anything tonight.`,
    recap: ({ answer }, chosen) => `They guessed that ${chosen} is the ${answer.role ? roleName(answer.role) : ''}.`,
  },

  gossip: {
    quiet: true,
    due: (_, seat) => seat.tokens.some((t) => t.kind === 'gossiped'),
    decision: ({ game, step }) => (step.impaired ? null : { label: 'Who dies', options: mortals(game) }),
    fill: ({ game, step, answer }, _, rng) => ({ ...answer, pick: step.impaired ? null : (pick(mortals(game), rng) ?? null) }),
    outcome: ({ game, step, who, answer }) => {
      if (step.impaired) return [{ text: `What ${who} said was true. But their ability does not work tonight, so nobody dies.` }];
      if (!answer.pick) return [{ text: `What ${who} said was true, but there is nobody who can die.` }];
      return [{ text: `What ${who} said was true, so somebody dies.` }, deathOf(game, answer.pick)];
    },
    commit: ({ game, self, answer }, say) => {
      self.tokens = self.tokens.filter((t) => t.kind !== 'gossiped');
      if (answer.pick) kill(game, answer.pick, 'ability', say, 'had told the truth, and that hit');
      else say('had told the truth, but nobody died.');
    },
    skipped: nothing('Nobody dies because of the Gossip tonight.'),
    asleep: (_, seat) => (seat.tokens.some((t) => t.kind === 'gossiped') ? null : 'Nothing true was said today'),
  },

  courtier: {
    due: (_, seat) => !hasSpent(seat, 'courtier'),
    asleep: (_, seat) => (hasSpent(seat, 'courtier') ? USED : null),
    choice: () => ({ count: 0, lead: '', blocked: [], guess: 'Choose a character to make drunk', optional: true }),
    ask: 'They point at a character, or shake their head to wait.',
    tap: 'Show them this phone, and they tap a character, or “Not tonight”.',
    outcome: ({ game, step, answer }) => {
      if (answer.pass) return [{ text: 'They keep their ability for later.' }];
      if (!answer.role) return [];
      if (step.impaired) return [{ text: 'Nothing happens, because their ability does not work. It is used up all the same.' }];
      const seat = holderOf(game, answer.role);
      return seat ? [{ who: seatName(game, seat.id), text: `is the ${roleName(answer.role)}, and is drunk for three nights and three days.` }] : [{ text: `Nobody is the ${roleName(answer.role)}, so nothing happens. Do not tell them.` }];
    },
    commit: ({ game, step, self, answer }, say) => {
      if (answer.pass || !answer.role) return say('waited.');
      placeToken(game, self.id, 'spent', 'courtier');
      const seat = holderOf(game, answer.role);
      if (seat) placeToken(game, seat.id, 'drunk', 'courtier', { void: step.impaired, by: self.id, until: game.cycle + 3 });
      say(`chose the ${roleName(answer.role)}. ${!seat ? 'Nobody has that character.' : step.impaired ? 'It had no effect.' : `${seatName(game, seat.id)} is drunk for three nights and days.`}`);
    },
    skipped: (who) => `${who} keeps their ability for another night.`,
    recap: ({ answer }) => (answer.pass || !answer.role ? 'They waited.' : `They chose the ${roleName(answer.role)}.`),
  },

  professor: {
    due: (_, seat) => !hasSpent(seat, 'professor'),
    asleep: (_, seat) => (hasSpent(seat, 'professor') ? USED : null),
    choice: (game) => ({ count: 1, lead: 'Choose a dead player', blocked: knownAlive(game), optional: true }),
    ask: 'They point at a dead player, or shake their head to wait.',
    outcome: ({ game, step, answer }) => {
      if (answer.pass) return [{ text: 'They keep their ability for later.' }];
      const seat = seatById(game, answer.targets[0]);
      if (!seat?.role) return [];
      const name = seatName(game, seat.id);
      if (step.impaired) return [{ text: `Nothing happens to ${name}, because their ability does not work. It is used up all the same.` }];
      if (seat.alive && !seat.feigns) return [{ text: `${name} is alive already, so nothing happens.` }];
      return isTownsfolk(seat)
        ? [{ who: name, text: `is the ${roleName(seat.role)}, a Townsfolk, and comes back to life.` }]
        : [{ text: `${name} is the ${roleName(seat.role)}, and not a Townsfolk. Nothing happens, and the ability is used up.` }];
    },
    commit: ({ game, step, self, answer }, say) => {
      const seat = seatById(game, answer.targets[0]);
      if (answer.pass || !seat) return say('waited.');
      placeToken(game, self.id, 'spent', 'professor');
      const works = !step.impaired && isTownsfolk(seat) && !seat.alive;
      say(`chose ${seatName(game, seat.id)}. ${works ? 'They are alive again.' : 'Nothing happened.'}`);
      if (works) resurrect(game, seat.id);
    },
    skipped: (who) => `${who} keeps their ability for another night.`,
    recap: ({ answer }, chosen) => (answer.pass || !chosen ? 'They waited.' : `They chose ${chosen}.`),
  },

  tinker: {
    quiet: true,
    due: (game, seat) => isAlive(seat) && can(game, seat, 'tinker') && shieldOf(game, seat, 'ability') === null,
    decision: ({ self }) => ({ label: 'Does the Tinker die tonight', nobody: 'They live', options: [self.id] }),
    fill: ({ self, answer }, _, rng) => ({ ...answer, pick: chance(0.2, rng) ? self.id : null }),
    outcome: ({ who, answer }) => (answer.pick ? [{ who, text: 'dies tonight, for no reason at all.' }] : [{ who, text: 'lives through this night. You can let them die at any other moment.' }]),
    commit: ({ game, answer }, say) => {
      if (!answer.pick) return;
      say('died. There was no reason.');
      strike(game, answer.pick, 'ability');
    },
    skipped: nothing('The Tinker lives through this night.'),
  },

  moonchild: {
    quiet: true,
    dead: true,
    // With a Philosopher there can be two of them, and only one has chosen. By hand, the storyteller may not have noted who.
    due: (game, seat) => players(game).some((s) => s.tokens.some((t) => t.kind === 'cursed')) && (hasSpent(seat, 'moonchild') || !players(game).some((s) => hasSpent(s, 'moonchild'))),
    outcome: ({ game, step, who }) => {
      const seat = players(game).find((s) => s.tokens.some((t) => t.kind === 'cursed'));
      if (!seat) return [];
      const name = seatName(game, seat.id);
      if (step.impaired) return [{ text: `${who} chose ${name}, but their ability does not work, so nobody dies.` }];
      return [{ text: `${who} chose ${name}, who is good.` }, deathOf(game, seat.id)];
    },
    commit: ({ game, step }, say) => {
      const seat = players(game).find((s) => s.tokens.some((t) => t.kind === 'cursed'));
      if (!seat) return;
      seat.tokens = seat.tokens.filter((t) => t.kind !== 'cursed');
      if (step.impaired) say(`had chosen ${seatName(game, seat.id)}. Nobody died, because their ability did not work.`);
      else kill(game, seat.id, 'ability', say, 'had chosen');
    },
    skipped: nothing('Whoever the Moonchild has chosen lives.'),
  },

  godfather: {
    informs: true,
    due: (game) => game.cycle === 1 || outsiderDied(game),
    asleep: (game) => (outsiderDied(game) ? null : 'Sleeps, because no Outsider died today'),
    choice: (game) => (game.cycle === 1 ? null : { count: 1, lead: 'An Outsider died today. Choose a player to kill', blocked: [] }),
    ask: (game) => (game.cycle === 1 ? 'Show them which Outsiders are in the game.' : 'An Outsider died today, so they point at a player to kill.'),
    fill: ({ game, answer }, enabled, rng) => {
      if (game.cycle > 1) return answer;
      const real = outsidersInPlay(game);
      const others = [...enabled].filter((id) => teamOf(id) === 'outsider' && !real.includes(id));
      return { ...answer, roles: answer.truthful ? real : sample(others.length > 0 ? others : real, Math.max(1, real.length), rng) };
    },
    cards: ({ game, answer }) => {
      if (game.cycle > 1 || !answer.roles) return [];
      return answer.roles.length > 0 ? [{ kind: 'roles', lead: 'These Outsiders are in play', roles: answer.roles }] : [{ kind: 'number', n: 0, note: 'There are no Outsiders in play' }];
    },
    outcome: ({ game, step, who, answer }) => {
      const target = answer.targets[0];
      if (game.cycle === 1 || !target) return [];
      return step.impaired ? [{ text: `Nobody dies, because the ability of ${who} does not work.` }] : [deathOf(game, target)];
    },
    commit: ({ game, step, answer }, say) => {
      if (game.cycle === 1) return say(answer.roles?.length ? `saw the Outsiders: ${and(answer.roles.map(roleName))}.` : 'learned that there are no Outsiders.');
      if (!answer.targets[0]) return say('chose nobody.');
      if (step.impaired) return say(`chose ${namesOf(game, answer.targets)}. It had no effect.`);
      kill(game, answer.targets[0], 'ability', say, 'chose');
    },
    skipped: nothing('The Godfather neither learns nor does anything tonight.'),
    recap: ({ game, answer }, chosen) => (game.cycle === 1 ? `They were shown ${answer.roles?.length ? and(answer.roles.map(roleName)) : 'that there are no Outsiders'}.` : `They chose ${chosen}.`),
    why: ({ game, answer }) => {
      if (game.cycle > 1 || !answer.roles) return null;
      const real = players(game).filter((s) => s.role && teamOf(s.role) === 'outsider');
      const right = [...answer.roles].sort().join() === outsidersInPlay(game).sort().join();
      const text = real.length === 0 ? 'There are no Outsiders in this game.' : `${and(real.map((s) => `${seatName(game, s.id)} is the ${roleName(s.role!)}`))}.`;
      return { right, text: right ? text : `Really, ${real.length === 0 ? 'there are no Outsiders in this game.' : text}` };
    },
  },

  devilsadvocate: {
    choice: (game, step) => ({ count: 1, lead: 'Choose who survives an execution tomorrow', blocked: [...new Set([...lastNight(game, step), ...knownDead(game)])] }),
    ask: (game, step) => {
      const last = lastNight(game, step)[0];
      return `They point at a living player${last ? `, but not at ${seatName(game, last)} again` : ', or at themselves'}.`;
    },
    effect: ({ game, answer }, weak) => {
      const name = namesOf(game, answer.targets);
      return weak ? `${weak}, so ${name} is not saved.` : `If ${name} is executed tomorrow, they survive.`;
    },
    commit: ({ game, step, self, answer }, say) => {
      if (!answer.targets[0]) return;
      placeToken(game, answer.targets[0], 'pardoned', 'devilsadvocate', { void: step.impaired, by: self.id, until: game.cycle + 1 });
      say(`chose ${namesOf(game, answer.targets)}, who would survive an execution.`);
    },
    skipped: nothing('Nobody is saved from an execution tomorrow.'),
  },

  assassin: {
    due: (_, seat) => !hasSpent(seat, 'assassin'),
    asleep: (_, seat) => (hasSpent(seat, 'assassin') ? USED : null),
    choice: () => ({ count: 1, lead: 'Choose a player to kill', blocked: [], optional: true }),
    ask: 'They point at a player to kill, or shake their head to wait.',
    outcome: ({ game, self, answer }) => {
      if (answer.pass) return [{ text: 'They keep their ability for later.' }];
      const seat = seatById(game, answer.targets[0]);
      if (!seat) return [];
      if (isImpaired(game, self)) return [{ text: 'Nobody dies, because their ability does not work. It is used up all the same.' }];
      const saved = shieldOf(game, seat, 'ability');
      return [seat.alive ? { who: seatName(game, seat.id), text: `dies${saved ? ', whatever protects them' : ''}.` } : deathOf(game, seat.id, 'assassin')];
    },
    commit: ({ game, self, answer }, say) => {
      if (answer.pass || !answer.targets[0]) return say('waited.');
      placeToken(game, self.id, 'spent', 'assassin');
      if (isImpaired(game, self)) return say(`chose ${namesOf(game, answer.targets)}. It had no effect.`);
      kill(game, answer.targets[0], 'assassin', say, 'chose');
    },
    skipped: (who) => `${who} keeps their ability for another night.`,
    recap: ({ answer }, chosen) => (answer.pass || !chosen ? 'They waited.' : `They chose ${chosen}.`),
  },

  /** Asked like the Demon they think they are. The real one hears whom they chose. */
  lunatic: {
    due: lunaticWakes,
    asleep: (game, seat) => (lunaticWakes(game, seat) ? null : 'Sleeps, as the Demon they believe in would'),
    choice: (game, step): Choice | null => {
      const believes = seatById(game, step.seats[0])?.believes;
      return believes && believes in BMR_DEMONS ? (BMR_DEMONS[believes as keyof typeof BMR_DEMONS].choice?.(game, step) ?? null) : { count: 1, lead: 'Choose a player to kill', blocked: [] };
    },
    ask: (game, step) => {
      const believes = seatById(game, step.seats[0])?.believes;
      return believes === 'shabaloth'
        ? 'They point at two players, as if they were the Demon.'
        : believes === 'po'
          ? poIsReady(game, step)
            ? 'They chose nobody the last time, so now they point at three players.'
            : 'They point at a player, or shake their head, as if they were the Demon.'
          : 'They point at a player, as if they were the Demon.';
    },
    outcome: ({ answer }) => (answer.targets.length > 0 || answer.pass ? [{ text: 'Nothing happens. They only think that they are the Demon.' }] : []),
    commit: ({ game, answer }, say) => say(`chose ${answer.targets.length > 0 ? namesOf(game, answer.targets) : 'nobody'}. Nothing happened.`),
    skipped: (who) => `${who} is not woken, although they think that they are the Demon. They may get suspicious.`,
    recap: (_, chosen) => (chosen ? `They chose ${chosen}.` : 'They chose nobody.'),
  },

  ...BMR_DEMONS,
};
