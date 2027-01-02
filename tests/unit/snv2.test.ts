import { describe, expect, it } from 'vitest';
import type { ShowCard } from '../../src/game/cards';
import { cueFor, explain, meaningOf, recap, skipNote, tonight } from '../../src/game/coach';
import { answerQuestion, checkWin, execute, lastWords, nominationVerdict, questionNote, resolveShot, slayerShot, stumble, stumbleNote, tellSavant, visitNote } from '../../src/game/day';
import { gain, killSeat, loseGain, placeToken, resolveAttack, resurrect, tokenLabels } from '../../src/game/effects';
import { EXAMPLES } from '../../src/game/examples';
import { announceDeaths, assignRole, chooseAbility, createGame, currentStep, dealBag, dieByHand, finishStep, goToStep, markTold, newSeat, overdueStep, setBelief, skipStep, startDay, startNight } from '../../src/game/game';
import { blankAnswer, canName, cardsFor, choiceOf, decisionOf, fillAnswer, isWaiting, nightSteps, outcomeOf, relevantRegisters, type Step } from '../../src/game/night';
import { chance, pick, sample, seededRng } from '../../src/game/random';
import { deadPlayers, evilDead } from '../../src/game/readings';
import { ROLES, alignmentOf, isDemon, roleOf, teamOf } from '../../src/game/roles';
import { taleFor, talesFor } from '../../src/game/savant';
import { alivePlayers, disguiseOf, gainOf, has, isEvil, isImpaired, players, seatById, sideOf, stepsBetween } from '../../src/game/seating';
import { generateBag } from '../../src/game/setup';
import { ROLE_IDS, type Answer, type Game, type RoleId } from '../../src/game/types';
import { EVERY, seat, table } from './helpers';

/** The Dreamer, the Oracle, the Savant and the Philosopher. */

function made(roles: Array<RoleId | null>, believes: Partial<Record<number, RoleId>> = {}): Game {
  const game = table(...roles);
  for (const [i, role] of Object.entries(believes)) seat(game, Number(i)).believes = role!;
  for (const s of players(game)) markTold(game, s.id);
  return game;
}
const begin = (game: Game): Game => {
  startNight(game, EVERY, seededRng(2));
  return game;
};
/** The night after the first one, which went by without anything worth telling. */
const later = (game: Game): Game => {
  Object.assign(game, { cycle: 1, stage: 'day' });
  return begin(game);
};
const open = (game: Game): Game => {
  Object.assign(game, { cycle: 1, stage: 'day' });
  game.day.morning = 'open';
  return game;
};
const morning = (game: Game): void => {
  startDay(game);
  announceDeaths(game);
  game.day.morning = 'open';
};
const stepFor = (game: Game, role: RoleId, id?: string): Step | undefined => nightSteps(game).find((s) => s.type === 'role' && s.role === role && (!id || s.seats[0] === id));
const NEITHER = { recluse: false, spy: false };
const answerTo = (game: Game, step: Step, patch: Partial<Answer> = {}, seed = 5): Answer => fillAnswer(game, step, { ...blankAnswer(), truthful: !step.impaired, ...patch }, EVERY, seededRng(seed));
/** This turn as it goes when the storyteller enters this. */
function take(game: Game, role: RoleId, patch: Partial<Answer> = {}, id?: string): void {
  const step = stepFor(game, role, id)!;
  goToStep(game, step.key, EVERY, seededRng(3));
  game.night.answers[step.key] = { ...blankAnswer(), ...patch };
  const now = stepFor(game, role, id)!;
  game.night.answers[step.key] = { ...answerTo(game, now, patch), ...patch };
  finishStep(game, EVERY, seededRng(4));
}
const choose = (game: Game, role: RoleId, id = 's0') => take(game, 'philosopher', { role }, id);
const seeds = Array.from({ length: 120 }, (_, i) => i);
const cardsOf = (game: Game, role: RoleId, patch: Partial<Answer> = {}, id?: string): ShowCard[] => {
  const step = stepFor(game, role, id)!;
  return seeds.flatMap((seed) => cardsFor(game, step, answerTo(game, step, patch, seed))).filter((c) => c.kind !== 'choose');
};
const numbers = (game: Game, role: RoleId, patch: Partial<Answer> = {}, id?: string) => [...new Set(cardsOf(game, role, patch, id).map((c) => (c.kind === 'number' ? c.n : -1)))].sort();

describe('the Dreamer', () => {
  const pairs = (game: Game, target: string, patch: Partial<Answer> = {}) => cardsOf(game, 'dreamer', { targets: [target], ...patch }).map((c) => (c.kind === 'roles' ? c.roles : [])) as Array<[RoleId, RoleId]>;

  it('is shown a good and an evil character, always in that order, and one of them is right', () => {
    const game = begin(made(['dreamer', 'imp', 'chef', 'baron', 'drunk', 'butler'], { 4: 'monk' }));
    for (const s of players(game).slice(1)) {
      const seen = pairs(game, s.id);
      expect(new Set(seen.map(String)).size).toBeGreaterThan(5);
      for (const pair of seen) {
        expect(pair.map(alignmentOf)).toEqual(['good', 'evil']);
        expect([s.role, pair.includes(s.role!)]).toEqual([s.role, true]);
        // A good character nobody can know they have would give it away. Unless it is the right one.
        if (s.role !== 'drunk') expect(['drunk', 'lunatic']).not.toContain(pair[0]);
      }
    }
  });

  it('cannot choose themselves, but the dead', () => {
    const game = later(made(['dreamer', 'imp', 'chef', 'baron', 'monk']));
    killSeat(game, 's2');
    expect(choiceOf(game, stepFor(game, 'dreamer')!)).toEqual({ count: 1, lead: 'Choose a player to learn about', blocked: ['s0'] });
    expect(pairs(game, 's2').every(([good]) => good === 'chef')).toBe(true);
  });

  it('is woken every night', () => {
    const game = begin(made(['dreamer', 'imp', 'chef', 'baron', 'monk']));
    take(game, 'dreamer', { targets: ['s1'] });
    expect(game.log.at(-1)!.text).toMatch(/^P0, Dreamer, learned that P1 is the .+ or the Imp\.$/);
    morning(game);
    expect(stepFor(begin(game), 'dreamer')).toBeDefined();
  });

  it('is shown two wrong ones while drunk or poisoned, and nothing that looks different', () => {
    const drunk = begin(made(['drunk', 'imp', 'chef', 'baron', 'monk'], { 0: 'dreamer' }));
    const poisoned = begin(made(['dreamer', 'imp', 'chef', 'poisoner', 'monk']));
    placeToken(poisoned, 's0', 'poisoned', 'poisoner', { by: 's3' });
    for (const game of [drunk, poisoned])
      for (const s of players(game).slice(1))
        for (const pair of pairs(game, s.id)) expect([pair.map(alignmentOf), pair.includes(s.role!)]).toEqual([['good', 'evil'], false]);
    const step = stepFor(drunk, 'dreamer')!;
    expect(explain(drunk, step, { ...answerTo(drunk, step, { targets: ['s1'] }), roles: ['chef', 'baron'] })!.text).toBe('False on purpose, because P0 is the Drunk. Neither of them is right. Really, P1 is the Imp.');
  });

  it('may be shown somebody else if the Recluse or the Spy passes for them', () => {
    const game = begin(made(['dreamer', 'imp', 'recluse', 'spy', 'monk']));
    const step = stepFor(game, 'dreamer')!;
    expect(relevantRegisters(game, step, answerTo(game, step, { targets: ['s2'], registers: NEITHER }))).toEqual(['recluse']);
    expect(relevantRegisters(game, step, answerTo(game, step, { targets: ['s1'], registers: NEITHER }))).toEqual([]);
    expect(pairs(game, 's2', { registers: NEITHER }).every(([good]) => good === 'recluse')).toBe(true);
    const passing = pairs(game, 's2', { registers: { recluse: true, spy: false } });
    expect(passing.every(([good, evil]) => good !== 'recluse' && alignmentOf(evil) === 'evil')).toBe(true);
    const answer = { ...answerTo(game, step, { targets: ['s2'], registers: { recluse: true, spy: false } }), roles: ['monk', 'baron'] as RoleId[] };
    expect(explain(game, step, answer)).toEqual({ right: true, text: 'True. P2 is the Recluse, and passes for the Baron here.' });
    expect(explain(game, step, { ...answer, targets: ['s3'], roles: ['chef', 'imp'], registers: { recluse: false, spy: true } })!.text).toBe('True. P3 is the Spy, and passes for the Chef here.');
  });

  it('comes with words for everything', () => {
    const game = begin(made(['dreamer', 'imp', 'chef', 'baron', 'monk']));
    const step = stepFor(game, 'dreamer')!;
    expect(cueFor(game, step, 'wake')).toBe('Wake P0. They point at a player, but not at themselves.');
    const answer = { ...answerTo(game, step, { targets: ['s1'] }), roles: ['chef', 'imp'] as RoleId[] };
    game.night.answers[step.key] = answer;
    expect([cueFor(game, step, 'tell'), recap(game, step, answer), skipNote(game, step)]).toEqual(['Now show P0 these two characters.', 'P1: they were shown the Chef and the Imp.', 'P0 learns nothing tonight.']);
    expect(cardsFor(game, step, answer).at(-1)).toEqual({ kind: 'roles', lead: 'P1 is one of these two', roles: ['chef', 'imp'] });
    expect(explain(game, step, answer)).toEqual({ right: true, text: 'True. P1 is the Imp. The Chef is only there to confuse.' });
    expect(explain(game, step, { ...answer, roles: ['chef', 'baron'] })).toEqual({ right: false, text: 'False because you chose so. Neither of them is right. Really, P1 is the Imp.' });
  });
});

describe('the Oracle', () => {
  it('counts the dead who are evil from the second night on, and those who died tonight as well', () => {
    const game = begin(made(['oracle', 'imp', 'chef', 'baron', 'monk', 'virgin', 'spy']));
    expect(stepFor(game, 'oracle')).toBeUndefined();
    morning(game);
    execute(game, 's3', 'vote');
    begin(game);
    expect(numbers(game, 'oracle')).toEqual([1]);
    take(game, 'imp', { targets: ['s2'] });
    expect(numbers(game, 'oracle')).toEqual([1]);
    const step = stepFor(game, 'oracle')!;
    expect(explain(game, step, answerTo(game, step))).toEqual({ right: true, text: 'True. Dead and evil: P3.' });
    take(game, 'oracle');
    expect(game.log.at(-1)!.text).toBe('P0, Oracle, learned 1.');
    killSeat(game, 's6');
    morning(game);
    expect(numbers(begin(game), 'oracle', { registers: NEITHER })).toEqual([2]);
    expect(numbers(game, 'oracle', { registers: { recluse: false, spy: true } })).toEqual([1]);
  });

  it('says it in good English', () => {
    const game = later(made(['oracle', 'imp', 'chef', 'baron', 'scarletwoman', 'virgin', 'monk']));
    const card = () => cardsOf(game, 'oracle')[0];
    expect(card()).toEqual({ kind: 'number', n: 0, note: 'of the dead players are evil' });
    killSeat(game, 's3');
    expect(card()).toEqual({ kind: 'number', n: 1, note: 'of the dead players is evil' });
    killSeat(game, 's4');
    expect(card()).toEqual({ kind: 'number', n: 2, note: 'of the dead players are evil' });
  });

  it('is told a wrong number while drunk, but never one that cannot be', () => {
    const game = later(made(['drunk', 'imp', 'chef', 'baron', 'monk', 'virgin'], { 0: 'oracle' }));
    // With nobody dead there is only one answer.
    expect(numbers(game, 'oracle')).toEqual([0]);
    killSeat(game, 's3');
    expect(numbers(game, 'oracle')).toEqual([0]);
    killSeat(game, 's2');
    expect(numbers(game, 'oracle')).toEqual([0, 2]);
    const step = stepFor(game, 'oracle')!;
    expect(explain(game, step, answerTo(game, step))!.text).toBe('False on purpose, because P0 is the Drunk. The true number is 1.');
  });

  it('may count the Recluse', () => {
    const game = later(made(['oracle', 'imp', 'recluse', 'baron', 'monk']));
    killSeat(game, 's2');
    const step = stepFor(game, 'oracle')!;
    expect(relevantRegisters(game, step, answerTo(game, step, { registers: NEITHER }))).toEqual(['recluse']);
    expect(numbers(game, 'oracle', { registers: { recluse: true, spy: false } })).toEqual([1]);
  });
});

describe('the Savant', () => {
  const near = (game: Game, a: string, b: string) => stepsBetween(game, a, b);
  /** Whether that is so, worked out from the words alone. */
  function isSo(game: Game, text: string): boolean {
    const all = players(game);
    const named = (words: string) => all.filter((s) => new RegExp(`\\b${s.name}\\b`).test(words));
    const evil = (list: typeof all) => list.filter(isEvil).length;
    const demon = alivePlayers(game).find((s) => isDemon(s.role))!;
    const pairs = all.map((s, i) => [s, all[(i + 1) % all.length]!] as const);
    const rules: Array<[RegExp, (m: RegExpMatchArray) => boolean]> = [
      [/^There (?:is|are) (no|\d+) Outsiders? in this game\.$/, (m) => all.filter((s) => teamOf(s.role!) === 'outsider').length === (m[1] === 'no' ? 0 : Number(m[1]))],
      [/^None of the dead players is evil\.$/, () => !all.some((s) => !s.alive && isEvil(s))],
      [/^(None|Exactly one|Exactly two|All three) of (.+) (?:is|are) evil\.$/, (m) => evil(named(m[2]!)) === ['None', 'Exactly one', 'Exactly two', 'All three'].indexOf(m[1]!)],
      [/^(.+) are on the same side\.$/, (m) => new Set(named(m[1]!).map(sideOf)).size === 1],
      [/^(.+) are on different sides\.$/, (m) => new Set(named(m[1]!).map(sideOf)).size === 2],
      [/^There is (an?|no) (.+) in this game\.$/, (m) => all.some((s) => roleOf(s.role!).name === m[2]) === (m[1] !== 'no')],
      [/^The Demon (sits|does not sit) next to a Minion\.$/, (m) => all.some((s) => teamOf(s.role!) === 'minion' && near(game, s.id, demon.id) === 1) === (m[1] === 'sits')],
      [/^The Demon sits closer to (.+) than to (.+)\.$/, (m) => near(game, demon.id, named(m[1]!)[0]!.id) < near(game, demon.id, named(m[2]!)[0]!.id)],
      [/^(.+), who is dead, was (evil|good)\.$/, (m) => sideOf(named(m[1]!)[0]!) === m[2]],
      [/^At least one of the dead players is evil\.$/, () => all.some((s) => !s.alive && isEvil(s))],
      [/^Somebody else’s ability does not work right now, because they are drunk or poisoned\.$/, () => all.slice(1).some((s) => isImpaired(game, s))],
      [/^Nobody else is drunk or poisoned right now\.$/, () => !all.slice(1).some((s) => isImpaired(game, s))],
      [/^One of (.+) is (an Outsider|a Minion)\.$/, (m) => named(m[1]!).filter((s) => teamOf(s.role!) === (m[2] === 'a Minion' ? 'minion' : 'outsider')).length === 1],
      [/^Somewhere at this table, two evil players sit next to each other\.$/, () => pairs.some((p) => p.every(isEvil))],
      [/^No two evil players sit next to each other\.$/, () => !pairs.some((p) => p.every(isEvil))],
    ];
    const rule = rules.find(([words]) => words.test(text));
    expect([text, rule !== undefined]).toEqual([text, true]);
    return rule![1](text.match(rule![0])!);
  }

  it('hears one thing that is so and one that is not, in any order, in every game there can be', () => {
    const kinds = new Set<string>();
    const orders = new Set<string>();
    for (let seed = 0; seed < 600; seed++) {
      const rng = seededRng(seed);
      const count = 5 + (seed % 11);
      const game = table(...Array.from({ length: count }, () => null));
      for (const s of game.seats) Object.assign(s, { kind: 'player', name: `P${s.id.slice(1)}` });
      game.bag = generateBag(count, EVERY, rng);
      dealBag(game, EVERY, EVERY, rng);
      for (const s of sample(players(game).slice(1).filter((s) => !isDemon(s.role)), seed % 4, rng)) killSeat(game, s.id), (s.shownDead = true);
      const self = seat(game, 0);
      const tales = talesFor(game, self, true, EVERY, rng);
      orders.add(tales.map((t) => t.right).join());
      expect(tales[0].about).not.toBe(tales[1].about);
      for (const tale of [...tales, ...talesFor(game, self, false, EVERY, rng)]) {
        expect([tale.text, isSo(game, tale.text)]).toEqual([tale.text, tale.right]);
        expect(tale.text).not.toMatch(/undefined|null|  |\p{Extended_Pictographic}/u);
        kinds.add(`${tale.about} ${tale.right}`);
        // Who is the Demon would be too much for one day, and a Savant knows that there is one.
        for (const { id, name } of ROLES) if (isDemon(id) || id === 'savant') expect(new RegExp(`\\b${name}\\b`).test(tale.text)).toBe(false);
      }
      expect(talesFor(game, self, false, EVERY, rng).map((t) => t.right)).toEqual([false, false]);
      // Another one of the same kind of truth.
      expect(taleFor(game, self, true, EVERY, rng, tales.map((t) => t.about))).toMatchObject({ right: true });
    }
    expect([...orders].sort()).toEqual(['false,true', 'true,false']);
    expect(kinds.size).toBe(20);
  });

  it('can come once a day, for as long as they live', () => {
    const game = open(made(['savant', 'imp', 'chef', 'baron', 'monk']));
    expect(visitNote(game, 's0')).toEqual({ counts: true, works: true, note: 'P0 is the Savant. Tell them both things, but not which one is true.' });
    const tales = talesFor(game, seat(game, 0), true, EVERY, seededRng(1));
    tellSavant(game, 's0', tales);
    expect(game.log.at(-1)!.text).toBe(`P0, as the Savant, was told two things: ${tales.map((t) => `“${t.text}” (${t.right})`).join(' ')}`);
    expect(visitNote(game, 's0')).toMatchObject({ counts: false, note: 'P0 has already been told two things today. Tell them to come back tomorrow.' });
    begin(game);
    // Never at night.
    expect(stepFor(game, 'savant')).toBeUndefined();
    morning(game);
    expect(visitNote(game, 's0').counts).toBe(true);
    tellSavant(game, 's0', []);
    expect(game.log.at(-1)!.text).toBe('P0, as the Savant, was told two things in your own words.');
    killSeat(game, 's0');
    expect(visitNote(game, 's0')).toMatchObject({ counts: false, note: 'P0 is dead, and does not learn anything any more. Tell them so.' });
  });

  it('is not told that it may all be false', () => {
    const poisoned = open(made(['savant', 'imp', 'chef', 'poisoner', 'sage']));
    placeToken(poisoned, 's0', 'poisoned', 'poisoner', { by: 's3' });
    expect(visitNote(poisoned, 's0')).toEqual({ counts: true, works: false, note: 'P0 is the Savant, but poisoned. Both things may be false. Do not let them notice.' });
    const drunk = open(made(['drunk', 'imp', 'chef', 'poisoner', 'sage'], { 0: 'savant' }));
    expect(visitNote(drunk, 's0')).toEqual({ counts: true, works: false, note: 'P0 is the Drunk, and only thinks that they are the Savant. Both things may be false. Do not let them notice.' });
    tellSavant(drunk, 's0', []);
    expect(visitNote(drunk, 's0').counts).toBe(false);
  });

  it('can be claimed by anybody, who gets nothing for it', () => {
    const game = open(made(['savant', 'imp', 'chef', 'baron', 'drunk'], { 4: 'empath' }));
    for (const id of ['s1', 's2', 's4']) {
      expect(visitNote(game, id)).toMatchObject({ counts: false, works: false });
      expect(visitNote(game, id).note).toMatch(/^P\d is not the Savant, so you do not owe them anything\. Talk to them for a moment all the same\./);
      tellSavant(game, id, []);
      expect([game.day.visits, game.log.at(-1)!.text]).toEqual([undefined, `P${id[1]} came to you as the Savant, but nothing comes of it.`]);
    }
  });
});

describe('the Philosopher', () => {
  it('is asked every night until they have chosen', () => {
    const game = begin(made(['philosopher', 'imp', 'chef', 'baron', 'monk']));
    const step = stepFor(game, 'philosopher')!;
    expect(choiceOf(game, step)).toMatchObject({ count: 0, good: true, optional: true });
    expect(cueFor(game, step, 'wake')).toBe('Wake P0. They point at a good character, or shake their head to wait.');
    expect(cueFor(game, step, 'wake', true)).toBe('Wake P0. Show them this phone, and they tap a good character, or “Not tonight”.');
    take(game, 'philosopher', { pass: true });
    expect(game.log.at(-1)!.text).toBe('P0, Philosopher, waited.');
    morning(game);
    begin(game);
    choose(game, 'monk');
    expect(game.log.some((e) => e.text === 'P0, Philosopher, chose the ability of the Monk. P4 is drunk.')).toBe(true);
    morning(game);
    expect(stepFor(begin(game), 'philosopher')).toBeUndefined();
    expect(tonight(game, 'dusk').find((t) => t.role === 'philosopher')).toMatchObject({ state: 'asleep', note: 'Has chosen an ability' });
  });

  it('can only name good characters that somebody can know they have', () => {
    const game = begin(made(['philosopher', 'imp', 'chef', 'baron', 'monk']));
    const [card] = cardsFor(game, stepFor(game, 'philosopher')!, blankAnswer(), EVERY);
    const roles = card?.kind === 'guess' ? card.roles : [];
    expect(roles).toEqual(ROLES.map((r) => r.id).filter((id) => alignmentOf(id) === 'good' && !['drunk', 'lunatic', 'philosopher'].includes(id)));
    for (const id of ROLE_IDS) expect([id, canName({ good: true }, id)]).toEqual([id, roles.includes(id)]);
  });

  it('takes the ability, and whoever is that character is drunk for as long as they are alive, sober and healthy', () => {
    const game = begin(made(['philosopher', 'imp', 'empath', 'poisoner', 'monk', 'chef']));
    const step = stepFor(game, 'philosopher')!;
    expect(outcomeOf(game, step, { ...blankAnswer(), role: 'empath' })).toEqual([
      { who: 'P0', text: 'has the ability of the Empath from now on.' },
      { who: 'P2', text: 'is the Empath, and is drunk for as long as P0 is alive, sober and healthy. Do not tell them.' },
    ]);
    choose(game, 'empath');
    expect([isImpaired(game, seat(game, 2)), isImpaired(game, seat(game, 0))]).toEqual([true, false]);
    // Both are woken tonight. One of them learns the truth.
    expect(nightSteps(game).filter((s) => s.role === 'empath').map((s) => [s.seats[0], s.impaired])).toEqual([['s0', false], ['s2', true]]);
    expect([numbers(game, 'empath', {}, 's0'), numbers(game, 'empath', {}, 's2')]).toEqual([[1], [0, 1]]);
    placeToken(game, 's0', 'poisoned', 'poisoner', { by: 's3' });
    expect([isImpaired(game, seat(game, 2)), isImpaired(game, seat(game, 0))]).toEqual([false, true]);
    killSeat(game, 's3');
    expect(isImpaired(game, seat(game, 2))).toBe(true);
    killSeat(game, 's0');
    expect(isImpaired(game, seat(game, 2))).toBe(false);
  });

  it('is woken as the character they have chosen, and only then', () => {
    const game = later(made(['philosopher', 'imp', 'chef', 'baron', 'virgin', 'mayor']));
    choose(game, 'monk');
    const step = stepFor(game, 'monk')!;
    expect([step.seats, step.impaired]).toEqual([['s0'], false]);
    expect(choiceOf(game, step)!.blocked).toEqual(['s0']);
    expect(tonight(game, 'dusk').find((t) => t.role === 'monk')).toMatchObject({ note: 'The Philosopher, who has chosen this' });
    take(game, 'monk', { targets: ['s2'] });
    expect(resolveAttack(game, 's1', 's2')).toEqual({ kind: 'none', why: 'protected' });
    expect(game.log.at(-1)!.text).toMatch(/^P0, .*Monk.* P2/);
    morning(game);
    // A turn of its own from now on, on every night but the first.
    expect(stepFor(begin(game), 'monk')?.seats).toEqual(['s0']);
  });

  it('learns tonight what others learn on the first night, and never again', () => {
    for (const role of ['washerwoman', 'librarian', 'investigator', 'chef', 'clockmaker', 'grandmother'] as const) {
      const game = later(made(['philosopher', 'imp', 'virgin', 'baron', 'saint', 'mayor']));
      const step = stepFor(game, 'philosopher')!;
      expect(outcomeOf(game, step, { ...blankAnswer(), role })[0]!.text).toContain('This is their first night with it');
      choose(game, role);
      // The Grandmother has a place of her own at the end of the night, and all others follow at once.
      if (role !== 'grandmother') expect([role, currentStep(game).role]).toEqual([role, role]);
      expect(cardsOf(game, role).length).toBeGreaterThan(0);
      take(game, role);
      expect(stepFor(game, role)).toBeDefined();
      expect(overdueStep(game)).toBeUndefined();
      morning(game);
      expect([role, stepFor(begin(game), role)]).toEqual([role, undefined]);
    }
    // On the first night it is simply their turn.
    const game = begin(made(['philosopher', 'imp', 'virgin', 'baron', 'saint', 'mayor']));
    expect(outcomeOf(game, stepFor(game, 'philosopher')!, { ...blankAnswer(), role: 'chef' })).toEqual([{ who: 'P0', text: 'has the ability of the Chef from now on.' }]);
    choose(game, 'chef');
    expect(nightSteps(game).filter((s) => s.role === 'chef')).toHaveLength(1);
  });

  it('gains nothing while drunk or poisoned, has used it up, and does not notice', () => {
    const game = later(made(['philosopher', 'imp', 'empath', 'poisoner', 'monk', 'chef']));
    take(game, 'philosopher', { pass: true });
    morning(game);
    begin(game);
    placeToken(game, 's0', 'poisoned', 'poisoner', { by: 's3' });
    const step = stepFor(game, 'philosopher')!;
    expect(outcomeOf(game, step, { ...blankAnswer(), role: 'empath' }).map((o) => o.text)).toEqual([
      'They gain nothing, because their ability does not work. It is used up all the same.',
      'Do not let them notice. From now on, act as if they could do what the Empath does.',
    ]);
    choose(game, 'empath');
    expect(isImpaired(game, seat(game, 2))).toBe(false);
    killSeat(game, 's3');
    // Healthy again, but that does not help any more.
    expect(isImpaired(game, seat(game, 0))).toBe(false);
    const turn = stepFor(game, 'empath', 's0')!;
    expect(turn.impaired).toBe(true);
    expect(explain(game, turn, answerTo(game, turn))!.text).toMatch(/^False on purpose, because P0 was drunk or poisoned when they chose this ability\./);
    expect(has(game, seat(game, 0), 'empath')).toBe(true);
    morning(game);
    begin(game);
    expect([stepFor(game, 'philosopher'), stepFor(game, 'empath', 's0')?.impaired]).toEqual([undefined, true]);
    expect(meaningOf(gainOf(seat(game, 0))!, false)).toContain('No effect, because they were drunk or poisoned when they chose it.');
  });

  it('only thinks so if they are the Drunk or the Marionette, and is treated like one all the same', () => {
    for (const role of ['drunk', 'marionette'] as const) {
      const game = begin(made([role, 'imp', 'empath', 'baron', 'monk', 'artist'], { 0: 'philosopher' }));
      choose(game, 'empath');
      expect([role, isImpaired(game, seat(game, 2)), stepFor(game, 'empath', 's0')?.impaired]).toEqual([role, false, true]);
      const day = open(made([role, 'imp', 'empath', 'baron', 'monk', 'chef'], { 0: 'philosopher' }));
      chooseAbility(day, 's0', 'artist', seededRng(1));
      expect(questionNote(day, 's0')).toMatchObject({ counts: true, note: expect.stringContaining('only thinks that they have the ability of the Artist') });
      answerQuestion(day, 's0', 'yes');
      expect(questionNote(day, 's0').counts).toBe(false);
      chooseAbility(day, 's0', 'savant', seededRng(1));
      expect(visitNote(day, 's0')).toMatchObject({ counts: true, works: false, note: expect.stringContaining('only thinks that they have the ability of the Savant') });
      // They turn out to believe in something else.
      setBelief(day, 's0', 'chef', EVERY, seededRng(1));
      expect(gainOf(seat(day, 0))).toBeUndefined();
    }
  });

  it('brings a red herring along with the Fortune Teller, unless there is one', () => {
    const game = begin(made(['philosopher', 'imp', 'chef', 'baron', 'monk']));
    const step = stepFor(game, 'philosopher')!;
    const answer = answerTo(game, step, { role: 'fortuneteller' });
    expect(decisionOf(game, step, answer)).toEqual({ label: 'Who is the red herring', options: ['s0', 's2', 's4'] });
    expect(decisionOf(game, step, { ...answer, role: 'empath' })).toBeNull();
    take(game, 'philosopher', { role: 'fortuneteller', pick: 's4' });
    expect(players(game).filter((s) => s.tokens.some((t) => t.kind === 'herring')).map((s) => s.id)).toEqual(['s4']);
    const teller = stepFor(game, 'fortuneteller')!;
    expect(answerTo(game, teller, { targets: ['s2', 's4'] }).yes).toBe(true);
    const real = begin(made(['philosopher', 'imp', 'fortuneteller', 'baron', 'monk']));
    placeToken(real, 's4', 'herring', 'fortuneteller');
    expect(decisionOf(real, stepFor(real, 'philosopher')!, { ...blankAnswer(), role: 'fortuneteller' })).toBeNull();
  });

  it('can do by day what the character can do', () => {
    const day = (role: RoleId) => {
      const game = open(made(['philosopher', 'imp', 'chef', 'baron', 'monk', 'virgin']));
      chooseAbility(game, 's0', role, seededRng(1));
      return game;
    };
    const slayer = day('slayer');
    expect(slayerShot(slayer, 's0', 's1').dies).toBe(true);
    resolveShot(slayer, 's0', 's1', true);
    expect(checkWin(slayer)?.team).toBe('good');
    expect(slayerShot(slayer, 's0', 's3').dies).toBe(false);
    const virgin = day('virgin');
    nominationVerdict(virgin, 's2', 's0').act?.(virgin);
    expect(virgin.day.execution?.seat).toBe('s2');
    // The real one is drunk.
    expect(isImpaired(virgin, seat(virgin, 5))).toBe(true);
    const artist = day('artist');
    expect(questionNote(artist, 's0').note).toBe('P0, the Philosopher, has the ability of the Artist. Answer truthfully, with yes or no. If you do not know, say so.');
    const savant = day('savant');
    expect(visitNote(savant, 's0')).toMatchObject({ counts: true, works: true });
    const saint = day('saint');
    execute(saint, 's0', 'vote');
    expect(checkWin(saint)?.team).toBe('evil');
    const mayor = day('mayor');
    for (const id of ['s2', 's3', 's4']) killSeat(mayor, id);
    expect(checkWin(mayor, { dayOver: true })?.team).toBe('good');
    const soldier = day('soldier');
    expect(resolveAttack(soldier, 's1', 's0')).toEqual({ kind: 'none', why: 'soldier' });
    const klutz = day('klutz');
    killSeat(klutz, 's0');
    seat(klutz, 0).shownDead = true;
    expect(lastWords(klutz, 's0')).toContain('Klutz');
    expect(stumbleNote(klutz, 's0', 's3')).toMatchObject({ counts: true, loses: true });
    stumble(klutz, 's0', 's3', true);
    expect(klutz.win).toEqual({ team: 'evil', reason: 'P0, with the ability of the Klutz, chose P3, who is evil.' });
    const recluse = day('recluse');
    expect(disguiseOf(recluse, seat(recluse, 0))).toBe('recluse');
  });

  it('wakes the Sage and the Ravenkeeper in them when they are killed', () => {
    for (const role of ['sage', 'ravenkeeper'] as const) {
      const game = later(made(['philosopher', 'imp', 'chef', 'baron', 'monk', 'virgin']));
      choose(game, role);
      expect(stepFor(game, role)).toBeUndefined();
      take(game, 'imp', { targets: ['s0'] });
      expect([role, game.night.deaths, stepFor(game, role)?.impaired]).toEqual([role, ['s0'], false]);
    }
  });

  it('changes sides with the abilities of the Goon and the Ogre', () => {
    const goon = later(made(['philosopher', 'po', 'chef', 'assassin', 'monk', 'virgin']));
    choose(goon, 'goon');
    take(goon, 'po', { targets: ['s0'] });
    expect([seat(goon, 0).alive, sideOf(seat(goon, 0)), isImpaired(goon, seat(goon, 1))]).toEqual([true, 'evil', true]);
    const told = nightSteps(goon).find((s) => s.type === 'turned')!;
    expect(cardsFor(goon, told, undefined)).toMatchObject([{ note: expect.stringContaining('You are still the Philosopher.') }]);
    const ogre = begin(made(['philosopher', 'imp', 'chef', 'baron', 'monk', 'virgin']));
    choose(ogre, 'ogre');
    take(ogre, 'ogre', { targets: ['s3'] });
    expect(sideOf(seat(ogre, 0))).toBe('evil');
  });

  it('can choose again after coming back to life', () => {
    const game = later(made(['philosopher', 'imp', 'empath', 'baron', 'monk', 'professor']));
    choose(game, 'empath');
    killSeat(game, 's0');
    morning(game);
    begin(game);
    resurrect(game, 's0');
    expect([gainOf(seat(game, 0)), isImpaired(game, seat(game, 2))]).toEqual([undefined, false]);
  });

  it('keeps up with changes the storyteller makes by hand', () => {
    const game = later(made(['philosopher', 'imp', 'empath', 'baron', 'monk', 'chef']));
    choose(game, 'empath');
    // Somebody else is the Empath now, and is drunk instead.
    assignRole(game, 's5', 'empath', EVERY, seededRng(1));
    assignRole(game, 's2', 'virgin', EVERY, seededRng(1));
    expect([2, 5].map((i) => isImpaired(game, seat(game, i)))).toEqual([false, true]);
    chooseAbility(game, 's0', 'monk', seededRng(1));
    expect([4, 5].map((i) => isImpaired(game, seat(game, i)))).toEqual([true, false]);
    expect(tokenLabels(seat(game, 0).tokens)).toEqual(['Also the Monk']);
    loseGain(game, seat(game, 0));
    expect(players(game).some((s) => isImpaired(game, s) || s.tokens.length > 0)).toBe(false);
    gain(game, 's0', 'monk');
    assignRole(game, 's0', 'chef', EVERY, seededRng(1));
    expect(players(game).some((s) => isImpaired(game, s) || gainOf(s))).toBe(false);
  });

  it('works as a gift from the Boffin', () => {
    const game = begin(made(['imp', 'boffin', 'empath', 'chef', 'monk', 'virgin', 'mayor']));
    game.gift = 'philosopher';
    choose(game, 'soldier');
    expect([has(game, seat(game, 0), 'soldier'), isEvil(seat(game, 0))]).toEqual([true, true]);
    killSeat(game, 's1');
    expect(has(game, seat(game, 0), 'soldier')).toBe(false);
  });

  it('never gets the app stuck, whatever they choose and whenever', () => {
    const chosen = new Set<RoleId>();
    for (let seed = 1; seed <= 150; seed++) {
      const rng = seededRng(seed);
      const count = 7 + (seed % 9);
      const game = table(...Array.from({ length: count }, () => null));
      for (const s of game.seats) Object.assign(s, { kind: 'player', name: `P${s.id.slice(1)}` });
      const pool = new Set([...EVERY].filter((id) => seed % 3 || id !== 'drunk'));
      game.bag = generateBag(count, pool, rng, { chosen: ['philosopher'] });
      dealBag(game, EVERY, EVERY, rng);
      for (const s of players(game)) markTold(game, s.id);
      for (let night = 0; night < 4; night++) {
        startNight(game, EVERY, rng);
        for (let i = 0; i < 90 && currentStep(game).type !== 'dawn'; i++) {
          const step = currentStep(game);
          if (step.type !== 'dusk') for (const phase of ['wake', 'tell', 'sleep'] as const) expect(cueFor(game, step, phase)).not.toMatch(/undefined|null|  /);
          const choice = choiceOf(game, step);
          if (choice) {
            const named = choice.guess ? pick(ROLES.map((r) => r.id).filter((id) => canName(choice, id)), rng)! : null;
            const pass = choice.optional && chance(0.2, rng);
            const targets = sample(players(game).filter((s) => !choice.blocked.includes(s.id)), choice.count, rng).map((s) => s.id);
            const answer = { ...blankAnswer(), truthful: !step.impaired, ...(pass ? { pass: true } : { targets, role: named }) };
            game.night.answers[step.key] = answer;
            const now = nightSteps(game).find((s) => s.key === step.key)!;
            game.night.answers[step.key] = fillAnswer(game, now, { ...answer, truthful: !now.impaired }, EVERY, rng);
            if (step.role === 'philosopher' && !pass) chosen.add(named!);
          }
          const answer = game.night.answers[step.key];
          if (answer && !isWaiting(game, step, answer))
            for (const line of [...outcomeOf(game, step, answer).map((o) => o.text), recap(game, step, answer), explain(game, step, answer)?.text ?? '', JSON.stringify(cardsFor(game, step, answer, EVERY))]) expect(line).not.toMatch(/undefined|  /);
          if (chance(0.05, rng)) skipStep(game, EVERY, rng);
          else finishStep(game, EVERY, rng);
        }
        expect([seed, currentStep(game).type]).toEqual([seed, 'dawn']);
        for (const entry of tonight(game, 'dawn')) expect(entry.note ?? '').not.toMatch(/undefined|null|  /);
        morning(game);
        if (checkWin(game)) break;
        const victim = pick(alivePlayers(game).filter((s) => !isDemon(s.role)), rng);
        execute(game, victim?.id ?? null, 'vote');
        if (checkWin(game, { dayOver: true })) break;
      }
      for (const entry of game.log) expect(entry.text).not.toMatch(/undefined|null|  /);
    }
    expect(chosen.size).toBeGreaterThan(30);
  });
});

describe('examples with these four', () => {
  const played = (role: RoleId, more: Array<[string, RoleId]> = [], night = 1): Game => {
    const cast = [...EXAMPLES[role].seats.map((s): [string, RoleId] => [s.name, s.role]), ...more];
    const game = createGame(cast.map(([name, is]) => ({ ...newSeat('player', name), id: name, role: is })));
    return Object.assign(game, { stage: 'night', cycle: night });
  };

  it('dreamer: Ben is the Artist or the Baron', () => {
    const game = played('dreamer', [['Cleo', 'imp'], ['Farah', 'monk']]);
    expect(cardsOf(game, 'dreamer', { targets: ['Ben'] })).toContainEqual(EXAMPLES.dreamer.card);
  });

  it('oracle: one of the two who have died is evil, and later still one', () => {
    const game = played('oracle', [['Cleo', 'imp'], ['Farah', 'monk'], ['Gus', 'virgin'], ['Hana', 'mayor']], 2);
    killSeat(game, 'Dana');
    killSeat(game, 'Ana');
    expect(new Set(cardsOf(game, 'oracle').map((c) => JSON.stringify(c)))).toEqual(new Set([JSON.stringify(EXAMPLES.oracle.card)]));
    killSeat(game, 'Farah');
    expect([evilDead(game, NEITHER).length, deadPlayers(game).length]).toEqual([1, 3]);
  });

  it('savant: exactly one of Ben and Cleo is evil', () => {
    const game = played('savant', [['Farah', 'monk']]);
    expect(['Ben', 'Cleo'].map((id) => isEvil(seatById(game, id)!))).toEqual([false, true]);
  });

  it('philosopher: is woken like an Empath, and Ana is drunk until they die', () => {
    const game = played('philosopher', [['Cleo', 'imp'], ['Farah', 'monk'], ['Gus', 'baron']]);
    take(game, 'philosopher', { role: 'empath' });
    expect([stepFor(game, 'empath', 'You')?.impaired, isImpaired(game, seatById(game, 'Ana')!)]).toEqual([false, true]);
    Object.assign(game, { cycle: 2 });
    dieByHand(game, 'You', EVERY, seededRng(1));
    expect(isImpaired(game, seatById(game, 'Ana')!)).toBe(false);
  });
});
