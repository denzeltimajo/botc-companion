import { describe, expect, it } from 'vitest';
import type { ShowCard } from '../../src/game/cards';
import { RUN, cueFor, explain, recap, skipNote, tonight } from '../../src/game/coach';
import { answerQuestion, checkWin, curse, execute, executionNote, lastWords, questionNote, stumble, stumbleNote } from '../../src/game/day';
import { feign, killSeat, placeToken, resurrect } from '../../src/game/effects';
import { exampleFor } from '../../src/game/examples';
import { announceDeaths, createGame, currentStep, dealBag, dieByHand, fillBag, finishStep, goToStep, markTold, newSeat, overdueStep, skipStep, startDay, startNight } from '../../src/game/game';
import { decodeGuide, encodeGuide, guideTitle } from '../../src/game/guideLink';
import { slidesOf, wakesUp, type Play } from '../../src/game/lessons';
import { howMany } from '../../src/game/lessons/basics';
import { blankAnswer, cardsFor, choiceOf, fillAnswer, isWaiting, moveDeath, nightSteps, relevantRegisters, type Step } from '../../src/game/night';
import { OFFICIAL, catchUp, guideName, lacks, readScript, writeScript, type Preset } from '../../src/game/presets';
import { chance, pick, sample, seededRng } from '../../src/game/random';
import { farthest, nearestMinion } from '../../src/game/readings';
import { ROLES, isDemon, linesFor, namedIn, roleOf, teamOf } from '../../src/game/roles';
import { alivePlayers, isImpaired, players, seatById, sideOf, stepsBetween } from '../../src/game/seating';
import { checkBag, countTeams, expectedCounts, generateBag, outsiderCounts } from '../../src/game/setup';
import { BMR_IDS, SNV_IDS, TB_IDS, type Answer, type Game, type RoleId } from '../../src/game/types';
import { ALL, seat, table } from './helpers';

/** The Clockmaker, the Artist, the Sage and the Klutz, and the script they came with: No Greater Joy by Steven Medway. */

const EVERY: ReadonlySet<RoleId> = new Set(ROLES.map((r) => r.id));
const NGJ = OFFICIAL.find((p) => p.id === 'ngj')!;
const JOY: ReadonlySet<RoleId> = new Set(NGJ.roles);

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
const stepFor = (game: Game, role: RoleId): Step | undefined => nightSteps(game).find((s) => s.type === 'role' && s.role === role);
const NEITHER = { recluse: false, spy: false };

function answerTo(game: Game, step: Step, patch: Partial<Answer> = {}, seed = 5): Answer {
  return fillAnswer(game, step, { ...blankAnswer(), truthful: !step.impaired, ...patch }, EVERY, seededRng(seed));
}
/** This turn as it goes when the storyteller taps these players. */
function take(game: Game, role: RoleId, targets: string[] = [], patch: Partial<Answer> = {}): void {
  const step = stepFor(game, role)!;
  goToStep(game, step.key, EVERY, seededRng(3));
  game.night.answers[step.key] = { ...blankAnswer(), targets };
  const now = stepFor(game, role)!;
  game.night.answers[step.key] = { ...answerTo(game, now, { targets }), ...patch };
  finishStep(game, EVERY, seededRng(4));
}
const seeds = Array.from({ length: 120 }, (_, i) => i);
const cardsOf = (game: Game, role: RoleId, patch: Partial<Answer> = {}): ShowCard[] => {
  const step = stepFor(game, role)!;
  return seeds.flatMap((seed) => cardsFor(game, step, answerTo(game, step, patch, seed)));
};
const morning = (game: Game): void => {
  startDay(game);
  announceDeaths(game);
  game.day.morning = 'open';
};

describe('the Clockmaker', () => {
  const steps = (...roles: Array<RoleId | null>) => nearestMinion(made(roles), NEITHER)!.steps;
  const numbers = (game: Game, patch?: Partial<Answer>) => [...new Set(cardsOf(game, 'clockmaker', patch).map((c) => (c.kind === 'number' ? c.n : -1)))].sort();

  it('counts from the Demon to the nearest Minion, the shorter way round', () => {
    expect(steps('imp', 'baron', 'clockmaker', 'chef', 'monk')).toBe(1);
    expect(steps('imp', 'clockmaker', 'baron', 'chef', 'monk')).toBe(2);
    // Past the first seat, where the circle closes.
    expect(steps('clockmaker', 'imp', 'chef', 'monk', 'saint', 'baron')).toBe(2);
    expect(steps('imp', 'clockmaker', 'chef', 'baron', 'monk', 'saint')).toBe(3);
    // The closer one of two.
    expect(steps('imp', 'chef', 'monk', 'baron', 'clockmaker', 'saint', 'virgin', 'spy', 'mayor')).toBe(2);
  });

  it('does not count gaps', () => {
    expect(steps('imp', null, 'baron', 'clockmaker', null, null, 'chef', 'monk')).toBe(1);
    expect(steps('imp', null, 'clockmaker', null, 'baron', 'chef', 'monk')).toBe(2);
  });

  it('agrees with walking round the table, whoever sits where', () => {
    for (const seed of seeds) {
      const rng = seededRng(seed);
      const size = 5 + (seed % 11);
      const game = made(sample([...TB_IDS], size, rng));
      if (!players(game).some((s) => isDemon(s.role)) || !players(game).some((s) => s.role && teamOf(s.role) === 'minion')) continue;
      const ring = players(game);
      const from = ring.findIndex((s) => isDemon(s.role));
      let steps = 0;
      const isThere = (i: number) => teamOf(ring[((i % size) + size) % size]!.role!) === 'minion';
      while (!isThere(from + steps) && !isThere(from - steps)) steps++;
      const near = nearestMinion(game, NEITHER)!;
      expect([seed, near.steps, stepsBetween(game, near.demon.id, near.minion.id)]).toEqual([seed, steps, steps]);
      expect(near.steps).toBeLessThanOrEqual(farthest(game));
    }
  });

  it('is woken once, on the first night, after the Empath and before the Chambermaid', () => {
    const game = begin(made(['investigator', 'empath', 'clockmaker', 'baron', 'chambermaid', 'imp']));
    expect(nightSteps(game).filter((s) => s.type === 'role').map((s) => s.role)).toEqual(['investigator', 'empath', 'clockmaker', 'chambermaid']);
    expect(numbers(game)).toEqual([2]);
    take(game, 'clockmaker');
    expect(game.log.at(-1)!.text).toBe('P2, Clockmaker, learned 2.');
    morning(game);
    expect(stepFor(begin(game), 'clockmaker')).toBeUndefined();
  });

  it('says one step, but two steps', () => {
    const note = (...roles: RoleId[]) => cardsOf(begin(made(roles)), 'clockmaker')[0];
    expect(note('clockmaker', 'imp', 'baron', 'chef', 'monk')).toEqual({ kind: 'number', n: 1, note: 'step from the Demon to the nearest Minion' });
    expect(note('imp', 'clockmaker', 'baron', 'chef', 'monk')).toEqual({ kind: 'number', n: 2, note: 'steps from the Demon to the nearest Minion' });
  });

  it('is told a wrong number while drunk or poisoned, and always one that could be true', () => {
    for (let size = 5; size <= 15; size++) {
      const others = TB_IDS.filter((id) => !['imp', 'baron', 'drunk'].includes(id)).slice(0, size - 3);
      const game = begin(made(['drunk', 'imp', 'baron', ...others], { 0: 'clockmaker' }));
      const wrong = numbers(game);
      expect([size, wrong]).toEqual([size, Array.from({ length: Math.floor(size / 2) - 1 }, (_, i) => i + 2)]);
      expect(explain(game, stepFor(game, 'clockmaker')!, answerTo(game, stepFor(game, 'clockmaker')!))!.text).toBe('False on purpose, because P0 is the Drunk. The true number is 1.');
    }
    const game = begin(made(['clockmaker', 'imp', 'chef', 'baron', 'monk', 'poisoner']));
    placeToken(game, 's0', 'poisoned', 'poisoner', { by: 's5' });
    expect(numbers(game)).toEqual([1, 3]);
  });

  it('may take the Recluse for a Minion, and the Spy for none, unless there is nobody else', () => {
    const recluse = begin(made(['clockmaker', 'imp', 'recluse', 'chef', 'baron', 'monk', 'virgin', 'mayor']));
    expect([numbers(recluse, { registers: NEITHER }), numbers(recluse, { registers: { recluse: true, spy: false } })]).toEqual([[3], [1]]);
    const spy = begin(made(['clockmaker', 'imp', 'spy', 'chef', 'baron', 'monk', 'virgin', 'mayor']));
    expect([numbers(spy, { registers: NEITHER }), numbers(spy, { registers: { recluse: false, spy: true } })]).toEqual([[1], [3]]);
    const alone = begin(made(['clockmaker', 'imp', 'spy', 'chef', 'monk']));
    expect(numbers(alone, { registers: { recluse: false, spy: true } })).toEqual([1]);
    // The storyteller sees the switch only where it changes something.
    const switches = (g: Game) => relevantRegisters(g, stepFor(g, 'clockmaker')!, answerTo(g, stepFor(g, 'clockmaker')!, { registers: NEITHER }));
    expect([switches(recluse), switches(spy), switches(alone)]).toEqual([['recluse'], ['spy'], []]);
    expect(explain(recluse, stepFor(recluse, 'clockmaker')!, answerTo(recluse, stepFor(recluse, 'clockmaker')!, { registers: { recluse: true, spy: false } }))!.text).toBe(
      'True. From P1, the Imp, to P2, the Recluse, it is one step. P2 is the Recluse, and passes for evil here.',
    );
  });

  it('always learns a one if there is a Marionette, and a zero without any Minion', () => {
    expect(numbers(begin(made(['clockmaker', 'imp', 'marionette', 'chef', 'baron'], { 2: 'empath' })))).toEqual([1]);
    const game = begin(made(['clockmaker', 'imp', 'monk', 'chef', 'mayor']));
    expect(numbers(game)).toEqual([0]);
    expect(explain(game, stepFor(game, 'clockmaker')!, answerTo(game, stepFor(game, 'clockmaker')!))!.text).toBe('True. There is no Minion in this game.');
  });

  it('learns it again after the Professor has brought them back', () => {
    const game = later(made(['clockmaker', 'professor', 'po', 'godfather', 'fool', 'gossip']));
    seat(game, 0).alive = false;
    seat(game, 0).shownDead = true;
    take(game, 'professor', ['s0']);
    expect(stepFor(game, 'clockmaker')).toBeDefined();
    expect(numbers(game)).toEqual([1]);
  });
});

describe('the Sage', () => {
  /** P0 is the Sage. */
  const attacked = (by: RoleId, targets: string[], ...others: RoleId[]): Game => {
    const game = later(made(['sage', by, 'chef', 'virgin', 'mastermind', ...others]));
    take(game, by, targets);
    return game;
  };

  it('is only woken if the Demon kills them', () => {
    expect(stepFor(later(made(['sage', 'imp', 'chef', 'monk', 'baron'])), 'sage')).toBeUndefined();
    expect(stepFor(attacked('imp', ['s0']), 'sage')).toBeDefined();
    expect(stepFor(attacked('imp', ['s2']), 'sage')).toBeUndefined();
    expect(stepFor(attacked('shabaloth', ['s2', 's0']), 'sage')).toBeDefined();
    // Nobody dies, so there is nothing to learn.
    const guarded = later(made(['sage', 'imp', 'monk', 'chef', 'baron']));
    take(guarded, 'monk', ['s0']);
    take(guarded, 'imp', ['s0']);
    expect([seat(guarded, 0).alive, stepFor(guarded, 'sage')]).toEqual([true, undefined]);
  });

  it('learns nothing from any other death', () => {
    const assassin = later(made(['sage', 'po', 'assassin', 'chef', 'fool', 'virgin']));
    take(assassin, 'po', ['s3']);
    take(assassin, 'assassin', ['s0']);
    expect([assassin.night.deaths, stepFor(assassin, 'sage')]).toEqual([['s3', 's0'], undefined]);
    const byHand = later(made(['sage', 'imp', 'baron', 'chef', 'monk', 'virgin']));
    dieByHand(byHand, 's0', EVERY, seededRng(1));
    expect([seat(byHand, 0).alive, stepFor(byHand, 'sage')]).toEqual([false, undefined]);
    const executed = later(made(['sage', 'imp', 'baron', 'chef', 'monk', 'virgin']));
    morning(executed);
    execute(executed, 's0', 'vote');
    expect(stepFor(begin(executed), 'sage')).toBeUndefined();
  });

  it('is woken by the poison of a Pukka as well, even while the Exorcist stops the Pukka', () => {
    for (const stopped of [false, true]) {
      const game = begin(made(['sage', 'pukka', 'exorcist', 'chef', 'godfather', 'virgin']));
      take(game, 'pukka', ['s0']);
      morning(game);
      begin(game);
      take(game, 'exorcist', [stopped ? 's1' : 's3']);
      if (stopped) {
        goToStep(game, 'stopped:s1', EVERY, seededRng(1));
        finishStep(game, EVERY, seededRng(1));
      } else take(game, 'pukka', ['s3']);
      expect([stopped, game.night.deaths, stepFor(game, 'sage')?.impaired]).toEqual([stopped, ['s0'], false]);
    }
  });

  it('dies instead of the Mayor, and is woken for it, also if the storyteller only decides that later', () => {
    const game = later(made(['sage', 'imp', 'mayor', 'chef', 'baron', 'virgin']));
    take(game, 'imp', ['s2'], { bounce: 's0' });
    expect([game.night.deaths, stepFor(game, 'sage') !== undefined]).toEqual([['s0'], true]);
    const moved = later(made(['empath', 'sage', 'imp', 'mayor', 'chef', 'baron', 'virgin']));
    take(moved, 'imp', ['s3'], { bounce: null });
    take(moved, 'empath');
    expect(overdueStep(moved)).toBeUndefined();
    moveDeath(moved, stepFor(moved, 'imp')!, 's1');
    expect(moved.night.deaths).toEqual(['s1']);
    expect(overdueStep(moved)?.role).toBe('sage');
    // And back again.
    moveDeath(moved, stepFor(moved, 'imp')!, 's3');
    expect([moved.night.deaths, moved.night.byDemon, stepFor(moved, 'sage')]).toEqual([['s3'], ['s3'], undefined]);
  });

  it('sees the Demon and somebody else who is alive, in the order in which they sit', () => {
    const game = attacked('imp', ['s0'], 'empath', 'monk');
    killSeat(game, 's6');
    const pairs = cardsOf(game, 'sage', { registers: NEITHER }).map((c) => (c.kind === 'seats' ? [c.lead, c.role, ...c.seats] : []));
    expect(new Set(pairs.map((p) => p.join())).size).toBeGreaterThanOrEqual(4);
    for (const [lead, role, a, b] of pairs) {
      expect([lead, role, a, a === b, b === 's6' || b === 's0']).toEqual(['One of these two is the Demon', undefined, 's1', false, false]);
    }
    const step = stepFor(game, 'sage')!;
    expect(cueFor(game, step, 'wake')).toBe('The Demon has killed P0. Wake them. Show them these two players.');
    const answer = { ...blankAnswer(), targets: ['s1', 's2'] };
    expect(explain(game, step, answer)).toEqual({ right: true, text: 'True. P1 is the Imp. P2, the Chef, is only there to confuse.' });
    expect(explain(game, step, { ...answer, targets: ['s2', 's3'] })).toEqual({ right: false, text: 'False because you chose so. Neither of them is the Demon. Really, P2 is the Chef and P3 is the Virgin.' });
    expect([recap(game, step, answer), skipNote(game, step)]).toEqual(['They were shown P1 or P2.', 'P0 learns nothing tonight.']);
  });

  it('is shown two innocent players while drunk or poisoned', () => {
    const drunk = later(made(['drunk', 'imp', 'chef', 'virgin', 'baron', 'mayor', 'monk'], { 0: 'sage' }));
    take(drunk, 'imp', ['s0']);
    const poisoned = later(made(['sage', 'imp', 'chef', 'virgin', 'poisoner', 'mayor', 'monk']));
    take(poisoned, 'poisoner', ['s0']);
    take(poisoned, 'imp', ['s0']);
    for (const game of [drunk, poisoned]) {
      const shown = cardsOf(game, 'sage').map((c) => (c.kind === 'seats' ? c.seats : []));
      expect(shown.every((ids) => ids.length === 2 && !ids.includes('s1') && !ids.includes('s0'))).toBe(true);
      expect(new Set(shown.flat()).size).toBe(5);
    }
  });

  it('may be shown the Recluse in place of the Demon', () => {
    const game = later(made(['sage', 'imp', 'recluse', 'virgin', 'baron', 'mayor', 'monk']));
    take(game, 'imp', ['s0']);
    const shown = (recluse: boolean) => cardsOf(game, 'sage', { registers: { recluse, spy: false } }).map((c) => (c.kind === 'seats' ? c.seats : []));
    expect(shown(false).every((ids) => ids.includes('s1'))).toBe(true);
    expect(shown(true).some((ids) => !ids.includes('s1'))).toBe(true);
    expect(shown(true).every((ids) => ids.includes('s1') || ids.includes('s2'))).toBe(true);
    expect(explain(game, stepFor(game, 'sage')!, { ...blankAnswer(), targets: ['s2', 's3'] })!.text).toBe('True. P2 is the Recluse, and passes for the Demon here. P3, the Virgin, is only there to confuse.');
  });

  it('counts as woken for the Chambermaid, and is listed as asleep otherwise', () => {
    const game = later(made(['sage', 'imp', 'chambermaid', 'virgin', 'baron', 'klutz']));
    expect(tonight(game, 'dusk').find((t) => t.role === 'sage')).toMatchObject({ state: 'asleep', note: 'Only if the Demon kills them' });
    take(game, 'imp', ['s0']);
    expect(tonight(game, 'dusk').find((t) => t.role === 'sage')).toMatchObject({ state: 'later' });
    take(game, 'sage');
    // Nobody but the storyteller knows yet that they are dead.
    take(game, 'chambermaid', ['s0', 's3']);
    expect(game.night.answers['chambermaid:s2']!.number).toBe(1);
  });

  it('has somebody to be shown even when hardly anybody is left', () => {
    const game = later(made(['sage', 'imp', 'chef', 'baron', 'monk']));
    for (const id of ['s3', 's4']) killSeat(game, id);
    game.night.deaths = [];
    take(game, 'imp', ['s0']);
    for (const card of cardsOf(game, 'sage')) expect(card).toMatchObject({ kind: 'seats', seats: ['s1', 's2'] });
  });
});

describe('the Artist', () => {
  const open = (game: Game): Game => {
    Object.assign(game, { cycle: 1, stage: 'day' });
    game.day.morning = 'open';
    return game;
  };

  it('gets one true answer, by day and alive', () => {
    const game = open(made(['artist', 'imp', 'chef', 'baron', 'sage']));
    expect(questionNote(game, 's0')).toEqual({ counts: true, note: 'P0 is the Artist. Answer truthfully, with yes or no. If you do not know, say so.' });
    answerQuestion(game, 's0', 'yes');
    expect(game.log.at(-1)!.text).toBe('P0 asked a question as the Artist. Your answer was yes.');
    expect(questionNote(game, 's0')).toEqual({ counts: false, note: 'P0 has already asked their question. Tell them so.' });
    answerQuestion(game, 's0', 'no');
    expect(seat(game, 0).tokens.filter((t) => t.kind === 'spent')).toHaveLength(1);
    const dead = open(made(['artist', 'imp', 'chef', 'baron', 'sage']));
    execute(dead, 's0', 'vote');
    expect(questionNote(dead, 's0').counts).toBe(false);
    // Never at night.
    expect(stepFor(begin(game), 'artist')).toBeUndefined();
  });

  it('is not told that they are poisoned, or that they only think they are the Artist', () => {
    const poisoned = open(made(['artist', 'imp', 'chef', 'poisoner', 'sage']));
    placeToken(poisoned, 's0', 'poisoned', 'poisoner', { by: 's3' });
    expect(questionNote(poisoned, 's0')).toEqual({ counts: true, note: 'P0 is the Artist, but poisoned. Your answer may be false. Do not let them notice.' });
    for (const role of ['drunk', 'marionette'] as const) {
      const game = open(made([role, 'imp', 'chef', 'poisoner', 'sage'], { 0: 'artist' }));
      expect(questionNote(game, 's0')).toEqual({ counts: true, note: `P0 is the ${role === 'drunk' ? 'Drunk' : 'Marionette'}, and only thinks that they are the Artist. Your answer may be false. Do not let them notice.` });
      answerQuestion(game, 's0', 'unknown');
      expect(questionNote(game, 's0').counts).toBe(false);
      expect(game.log.at(-1)!.text).toBe('P0 asked a question as the Artist. Your answer was that you do not know.');
    }
  });

  it('can be claimed by anybody, who gets nothing for it', () => {
    const game = open(made(['artist', 'imp', 'chef', 'baron', 'drunk'], { 4: 'empath' }));
    for (const id of ['s1', 's2', 's4']) {
      const { counts, note } = questionNote(game, id);
      expect([counts, note.includes('is not the Artist, so you do not have to answer.')]).toEqual([false, true]);
      answerQuestion(game, id, 'yes');
      expect(seatById(game, id)!.tokens).toEqual([]);
    }
    expect(questionNote(game, 's0').counts).toBe(true);
  });

  it('can ask once more after coming back to life, and a Demon can do it thanks to the Boffin', () => {
    const game = open(made(['artist', 'imp', 'boffin', 'baron', 'sage']));
    answerQuestion(game, 's0', 'yes');
    execute(game, 's0', 'vote');
    resurrect(game, 's0');
    expect(questionNote(game, 's0').counts).toBe(true);
    game.gift = 'artist';
    seat(game, 0).role = 'chef';
    expect(questionNote(game, 's1')).toMatchObject({ counts: true, note: 'P1, the Demon, has the ability of the Artist. Answer truthfully, with yes or no. If you do not know, say so.' });
  });
});

describe('the Klutz', () => {
  /** P0 is the Klutz, and has just been executed. */
  const fallen = (...others: RoleId[]): Game => {
    const game = made(['klutz', ...others]);
    Object.assign(game, { cycle: 1, stage: 'day' });
    game.day.morning = 'open';
    execute(game, 's0', 'vote');
    return game;
  };

  it('loses the game for good by choosing somebody evil, and nothing happens with somebody good', () => {
    const game = fallen('imp', 'chef', 'baron', 'sage', 'empath');
    expect(checkWin(game)).toBeNull();
    expect(stumbleNote(game, 's0', 's2')).toEqual({ counts: true, loses: false, note: 'P0 is the Klutz, and P2 is good. Nothing happens. Say so, and the game goes on.' });
    expect(stumbleNote(game, 's0', 's3')).toEqual({ counts: true, loses: true, note: 'P0 is the Klutz, and P3 is evil. The good team loses at once.' });
    const lucky = structuredClone(game);
    stumble(lucky, 's0', 's2', false);
    expect([checkWin(lucky), lucky.log.at(-1)!.text]).toEqual([null, 'P0 chose P2 as the Klutz. Nothing happened.']);
    expect(stumbleNote(lucky, 's0', 's3')).toMatchObject({ counts: false, loses: false, note: 'P0 has already chosen somebody. Nothing happens.' });
    stumble(game, 's0', 's3', true);
    expect(checkWin(game)).toEqual({ team: 'evil', reason: 'P0, the Klutz, chose P3, who is evil.' });
    expect(game.log.at(-1)!.text).toBe('P0 chose P3 as the Klutz, and lost the game for their team.');
  });

  it('does not depend on how they died', () => {
    const game = later(made(['klutz', 'imp', 'chef', 'baron', 'sage', 'empath']));
    take(game, 'imp', ['s0']);
    expect(lastWords(game, 's0')).toBe('P0 is the Klutz. As soon as they hear that they are dead, they choose a living player out loud. Then tap “Klutz”.');
    morning(game);
    expect(stumbleNote(game, 's0', 's1').loses).toBe(true);
  });

  it('has to be dead, and to choose somebody alive', () => {
    const game = made(['klutz', 'imp', 'chef', 'baron', 'sage', 'empath']);
    Object.assign(game, { cycle: 1, stage: 'day' });
    expect(stumbleNote(game, 's0', 's1').note).toBe('P0 is the Klutz, but alive. They only choose once they have died.');
    killSeat(game, 's0');
    killSeat(game, 's3');
    expect(stumbleNote(game, 's0', 's3')).toMatchObject({ counts: false, note: 'P3 is dead. Let them choose somebody who is alive.' });
    expect(stumbleNote(game, 's4', 's1')).toMatchObject({ counts: false, loses: false, note: 'P4 is not the Klutz. Nothing happens.' });
    stumble(game, 's0', 's3', false);
    expect(stumbleNote(game, 's0', 's1').loses).toBe(true);
  });

  it('does nothing while drunk or poisoned', () => {
    const game = fallen('imp', 'chef', 'poisoner', 'sage', 'empath');
    placeToken(game, 's0', 'poisoned', 'poisoner', { by: 's3' });
    expect(stumbleNote(game, 's0', 's1')).toEqual({ counts: true, loses: false, note: 'P0 is the Klutz, but poisoned. Nothing happens, whoever they choose.' });
    // Somebody who only believes it has nothing to lose.
    const puppet = fallen('imp', 'chef', 'marionette', 'sage', 'empath');
    seat(puppet, 3).believes = 'klutz';
    killSeat(puppet, 's3');
    expect(stumbleNote(puppet, 's3', 's1')).toMatchObject({ counts: false, loses: false });
  });

  it('leaves it to the storyteller what a Recluse and a Spy pass for', () => {
    const game = fallen('imp', 'recluse', 'spy', 'sage', 'empath');
    expect(stumbleNote(game, 's0', 's2')).toMatchObject({ counts: true, loses: false });
    expect(stumbleNote(game, 's0', 's3')).toMatchObject({ counts: true, loses: true });
    for (const id of ['s2', 's3']) expect(stumbleNote(game, 's0', id).note).toContain('You decide whether the good team loses.');
    stumble(game, 's0', 's2', true);
    expect(checkWin(game)).toEqual({ team: 'evil', reason: 'P0, the Klutz, chose P2, who passes for evil.' });
  });

  it('loses it for the side they are on', () => {
    const game = fallen('imp', 'chef', 'baron', 'sage', 'empath');
    seat(game, 0).turned = 'evil';
    expect(stumbleNote(game, 's0', 's3').note).toBe('P0 is the Klutz, and P3 is evil. The evil team loses at once.');
    stumble(game, 's0', 's3', true);
    expect(checkWin(game)?.team).toBe('good');
  });

  it('is announced to the storyteller, like the Moonchild, until they have chosen', () => {
    const game = fallen('imp', 'chef', 'baron', 'sage', 'empath');
    expect(executionNote(game)).toBe('P0 was the Klutz. As soon as they hear that they are dead, they choose a living player out loud. Then tap “Klutz”. The game goes on.');
    stumble(game, 's0', 's2', false);
    expect([lastWords(game, 's0'), executionNote(game)]).toEqual([null, 'P0 was the Klutz. Keep that to yourself. The game goes on.']);
    const moon = made(['moonchild', 'po', 'fool', 'gossip', 'godfather', 'courtier']);
    Object.assign(moon, { cycle: 1, stage: 'day' });
    expect(lastWords(moon, 's0')).toBeNull();
    execute(moon, 's0', 'vote', false);
    expect(executionNote(moon)).toContain('P0 was the Moonchild. As soon as they hear');
    curse(moon, 's0', 's2');
    expect(lastWords(moon, 's0')).toBeNull();
    // A Zombuul who only seems dead has nothing to add, and neither has anybody else.
    const zombuul = made(['zombuul', 'chef', 'fool', 'gossip', 'godfather']);
    feign(zombuul, 's0');
    expect([lastWords(zombuul, 's0'), lastWords(zombuul, null)]).toEqual([null, null]);
  });
});

describe('No Greater Joy', () => {
  // As published: https://www.botcscripts.com/script/77/4.0.0
  const FILE = ['clockmaker', 'investigator', 'empath', 'chambermaid', 'artist', 'sage', 'drunk', 'klutz', 'scarletwoman', 'baron', 'imp'].map((id) => ({ id }));

  it('has exactly the characters of the script', () => {
    expect([NGJ.name, NGJ.author]).toEqual(['No Greater Joy', 'Steven Medway']);
    const read = readScript(JSON.stringify([{ id: '_meta', name: NGJ.name, author: NGJ.author }, ...FILE])).preset!;
    expect(read.others).toBeUndefined();
    expect(read).toEqual({ name: NGJ.name, author: NGJ.author, roles: NGJ.roles });
    expect(countTeams(NGJ.roles)).toEqual({ townsfolk: 6, outsider: 2, minion: 2, demon: 1 });
    expect(lacks(NGJ.roles)).toBeNull();
    const { preset } = readScript(writeScript(NGJ));
    expect(preset).toEqual(read);
  });

  it('is what the players’ guide is called, whichever of its characters are hidden', () => {
    const config = decodeGuide(encodeGuide({ roles: NGJ.roles, tips: true, notes: true, ...guideName(NGJ) }))!;
    expect([guideTitle(config), config.roles]).toEqual(['No Greater Joy', NGJ.roles]);
    // Published sets have no need for it, so their codes stay as short as they were.
    expect(OFFICIAL.map((p) => guideName(p).name)).toEqual([undefined, undefined, 'No Greater Joy']);
  });

  it('is completed on devices that imported it before the app knew everybody', () => {
    const old = { id: 'x', name: 'No Greater Joy', roles: ['investigator', 'empath', 'drunk', 'scarletwoman', 'baron', 'imp', 'chambermaid'], others: ['clockmaker', 'artist', 'sage', 'klutz', 'seamstress'].map((id) => ({ id, name: id, entry: { id } })) } as unknown as Preset;
    const now = catchUp(old);
    expect(now.roles).toEqual(NGJ.roles);
    expect(now.others!.map((o) => o.id)).toEqual(['seamstress']);
    expect(catchUp({ ...old, others: old.others!.slice(0, 4) })).not.toHaveProperty('others');
    expect(catchUp(now)).toBe(now);
  });

  it('is drawn as the rules say for five and six players, with either Minion', () => {
    for (const count of [5, 6]) {
      const drawn: Record<string, number> = {};
      for (let seed = 0; seed < 600; seed++) {
        const bag = generateBag(count, JOY, seededRng(seed * 7 + count));
        const minion = bag.includes('baron') ? 'baron' : 'scarletwoman';
        drawn[minion] = (drawn[minion] ?? 0) + 1;
        const teams = countTeams(bag);
        // There are only two Outsiders to add, so with six players the Baron brings one.
        const outsider = minion === 'baron' ? 2 : count - 5;
        expect(teams).toEqual({ townsfolk: count - 2 - outsider, outsider, minion: 1, demon: 1 });
        expect(teams).toEqual(expectedCounts(count, bag, JOY));
        expect(checkBag(count, bag, JOY).issues).toEqual([]);
      }
      expect(Math.min(drawn.baron!, drawn.scarletwoman!)).toBeGreaterThan(200);
    }
    expect([5, 6, 7, 8, 9].map((n) => outsiderCounts(n, ['baron'], JOY)[0])).toEqual([2, 2, 2, 2, 2]);
    // It is no use drawing a Baron who changes nothing.
    for (let seed = 0; seed < 200; seed++) expect(generateBag(9, JOY, seededRng(seed))).not.toContain('baron');
    // Nothing is different where there are enough of them.
    for (let n = 5; n <= 15; n++) expect(outsiderCounts(n, ['baron'], ALL)).toEqual(outsiderCounts(n, ['baron']));
  });

  it('is practiced among its own characters, at every table that has enough of them', () => {
    const play: Play = { picks: [], seed: 1, actor: null, round: 0, yes: null, number: null, guess: null, pass: false, listed: NGJ.roles };
    const woken = NGJ.roles.filter(wakesUp);
    expect(woken).toEqual(['investigator', 'empath', 'drunk', 'scarletwoman', 'baron', 'imp', 'chambermaid', 'clockmaker', 'sage']);
    const seen = new Set<RoleId>();
    for (const role of woken)
      for (let count = 5; count <= 15; count++)
        for (let seed = 1; seed <= 12; seed++) {
          const chairs = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `P${i}`, empty: false }));
          const cards = slidesOf(role, { ...play, seed }, chairs).flatMap(({ scene }) => (scene.kind === 'wake' && scene.card ? [scene] : []));
          expect([role, count, cards.length > 0]).toEqual([role, count, true]);
          for (const { card, game } of cards) {
            const shown = [...players(game).flatMap((s) => (s.role ? [s.role] : [])), ...('role' in card! && card.role ? [card.role] : []), ...(count < 7 && 'roles' in card! ? card.roles : [])];
            if (count <= 8) expect([role, count, shown.filter((id) => !JOY.has(id))]).toEqual([role, count, []]);
            for (const id of shown) seen.add(id);
          }
        }
    expect(NGJ.roles.every((id) => seen.has(id))).toBe(true);
    // Every other list is practiced as before.
    const chairs = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, empty: false }));
    const { listed: _, ...plain } = play;
    // Every sign gets an id of its own, each time.
    const told = (role: RoleId, how: Play) => JSON.stringify(slidesOf(role, how, chairs)).replace(/"id":"[0-9a-f]{12}"/g, '');
    for (const role of TB_IDS.filter(wakesUp)) for (const listed of [TB_IDS, TB_IDS.slice(4), [...EVERY]]) expect(told(role, { ...plain, listed })).toBe(told(role, plain));
  });

  it('is counted right in the tutorial', () => {
    const say = (players: number, listed: readonly RoleId[]) => howMany({ players, listed })[0]!.say;
    expect(say(5, NGJ.roles)).toContain(' A Baron adds two Outsiders and takes away two Townsfolk, and I would not tell you.');
    expect(say(6, NGJ.roles)).toContain(' A Baron adds one Outsider and takes away one Townsfolk, and I would not tell you.');
    expect(say(9, NGJ.roles)).not.toContain('Baron');
    expect(say(6, TB_IDS)).toContain(' A Baron adds two Outsiders and takes away two Townsfolk, and I would not tell you.');
  });
});

describe('advice about characters who are not on the list', () => {
  it('is left out, and the published sets keep every line', () => {
    const lines = (id: RoleId) => [...roleOf(id).how, ...roleOf(id).tips.play, ...(roleOf(id).tips.bluff ?? []), ...roleOf(id).tips.facing];
    for (const list of [TB_IDS, BMR_IDS] as ReadonlyArray<readonly RoleId[]>)
      for (const id of list) {
        const foreign = lines(id).filter((line) => namedIn(line).some((r) => !list.includes(r)));
        // Only what was written for another list.
        for (const line of foreign) expect(namedIn(line).some((r) => (SNV_IDS as readonly RoleId[]).includes(r)), line).toBe(true);
        expect(foreign.length).toBeLessThanOrEqual(1);
      }
    for (const id of NGJ.roles) {
      const { how, tips } = roleOf(id);
      expect([id, linesFor(NGJ.roles, how).length > 0, linesFor(NGJ.roles, tips.play).length > 1, linesFor(NGJ.roles, tips.facing).length > 0]).toEqual([id, true, true, true]);
      expect(linesFor(NGJ.roles, RUN[id]).length).toBeGreaterThan(0);
      for (const line of [...linesFor(NGJ.roles, lines(id)), ...linesFor(NGJ.roles, RUN[id])]) expect(line).not.toMatch(/Recluse|Spy|Poisoner|Fortune Teller|Exorcist/);
    }
  });

  it('finds names in a text, and not every word that looks like one', () => {
    expect(namedIn('An Empath is drunk, and so are two Gamblers.')).toEqual(['empath', 'gambler']);
    expect(namedIn('The Devil’s Advocate and the Fortune Teller. A Po is no Pompadour.')).toEqual(['devilsadvocate', 'fortuneteller', 'po']);
  });

  it('goes for the examples as well', () => {
    for (const id of NGJ.roles) {
      const { seats, card, story } = exampleFor(id, NGJ.roles);
      const all = [...seats.map((s) => s.role), ...(card && 'role' in card && card.role ? [card.role] : []), ...story.flatMap(namedIn)];
      expect([id, all.filter((r) => !JOY.has(r))]).toEqual([id, []]);
    }
    for (const id of TB_IDS) expect([id, exampleFor(id, TB_IDS)]).toEqual([id, exampleFor(id, [...EVERY])]);
  });
});

describe('random games', () => {
  /** A whole game with claims by day, true and false ones, looking at everything the storyteller would read. */
  function play(list: ReadonlySet<RoleId>, count: number, seed: number, must: RoleId[] = []): Game {
    const rng = seededRng(seed);
    const game = createGame(Array.from({ length: count }, (_, i) => ({ ...newSeat('player', `P${i}`), id: `s${i}` })));
    fillBag(game, list, list, rng, must);
    dealBag(game, list, list, rng);
    expect(players(game).every((s) => s.role !== null)).toBe(true);
    const clean = (text: string | null) => expect(text ?? '').not.toMatch(/undefined|null|\[object|NaN|  /);
    for (let turn = 0; turn < 14 && !game.win; turn++) {
      startNight(game, list, rng);
      for (let i = 0; i < 60 && currentStep(game).type !== 'dawn'; i++) {
        const step = currentStep(game);
        const choice = choiceOf(game, step);
        if (choice) {
          const free = players(game).filter((s) => !choice.blocked.includes(s.id)).map((s) => s.id);
          const targets = sample(free, choice.count, rng);
          game.night.answers[step.key] = { ...answerTo(game, step, { targets }, seed), ...(choice.optional && free.length < choice.count ? { pass: true } : {}), ...(choice.guess ? { role: pick([...list], rng)! } : {}) };
          if (isWaiting(game, step, game.night.answers[step.key])) {
            skipStep(game, list, rng);
            continue;
          }
        }
        const answer = game.night.answers[step.key];
        for (const line of [cueFor(game, step, 'wake'), cueFor(game, step, 'tell'), skipNote(game, step), recap(game, step, answer), answer ? (explain(game, step, answer)?.text ?? '') : '']) clean(line);
        if (step.role === 'sage') {
          expect(game.night.byDemon).toContain(step.seats[0]);
          const [card] = cardsFor(game, step, answer);
          if (card?.kind !== 'seats') throw new Error('the Sage saw nothing');
          const demon = card.seats.some((id) => isDemon(seatById(game, id)!.role));
          if (isImpaired(game, seatById(game, step.seats[0])!)) expect(demon).toBe(false);
          else if (!players(game).some((s) => s.role === 'recluse')) expect(demon).toBe(true);
        }
        finishStep(game, list, rng);
      }
      expect(currentStep(game).type).toBe('dawn');
      startDay(game);
      announceDeaths(game);
      game.day.morning = 'open';
      if ((game.win = checkWin(game))) break;
      // Somebody asks a question, whoever they are.
      const asks = pick(players(game), rng)!;
      const note = questionNote(game, asks.id);
      clean(note.note);
      answerQuestion(game, asks.id, pick(['yes', 'no', 'unknown'] as const, rng)!);
      if (note.counts) expect(questionNote(game, asks.id).counts).toBe(false);
      const executed = chance(0.7, rng) ? pick(alivePlayers(game), rng)! : null;
      execute(game, executed?.id ?? null, 'vote');
      clean(executionNote(game));
      // Every Klutz who is dead by now chooses.
      for (const klutz of players(game).filter((s) => s.role === 'klutz' && !s.alive)) {
        const target = pick(alivePlayers(game), rng);
        if (!target || checkWin(game)) break;
        const { loses, note: read, counts } = stumbleNote(game, klutz.id, target.id);
        clean(read);
        if (counts && !isImpaired(game, klutz) && target.role !== 'recluse' && target.role !== 'spy') expect(loses).toBe(sideOf(target) === 'evil');
        stumble(game, klutz.id, target.id, loses);
        expect(checkWin(game)?.team).toBe(loses ? 'evil' : undefined);
      }
      game.win = checkWin(game, { dayOver: true });
    }
    return game;
  }

  it('of No Greater Joy, for every number of players it can be played with', () => {
    const reasons = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const { win } = play(JOY, 5 + (seed % 5), seed);
      if (win) reasons.add(`${win.team}: ${win.reason.replace(/P\d/g, 'P')}`);
    }
    expect([...reasons].sort()).toEqual(['evil: Only two players are left alive.', 'evil: P, the Klutz, chose P, who is evil.', 'good: The Demon is dead.']);
  });

  it('with these four among everybody else', () => {
    for (let seed = 1; seed <= 90; seed++) play(EVERY, 7 + (seed % 9), seed * 3, sample([...SNV_IDS], 1 + (seed % 3), seededRng(seed)));
  });
});
