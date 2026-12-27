import { describe, expect, it } from 'vitest';
import { MEETING, RUN, cueFor, effectOf, explain, meaningOf, recap, signsOn, skipNote, tonight, wasSkipped } from '../../src/game/coach';
import { execute } from '../../src/game/day';
import { becomeDemon, placeToken } from '../../src/game/effects';
import { currentStep, dealBag, finishStep, goToStep, setHerring, skipStep, startDay, startNight, unskipStep } from '../../src/game/game';
import { blankAnswer, choiceOf, fillAnswer, givesInfo, nightSteps, randomTargets, type Step } from '../../src/game/night';
import { seededRng } from '../../src/game/random';
import { knowsCharacter, players } from '../../src/game/seating';
import { ROLE_IDS, type Answer, type Game, type RoleId } from '../../src/game/types';
import { ALL, seat, table } from './helpers';

const rng = seededRng(4);
const know = (game: Game) => {
  for (const s of players(game)) s.told = s.role === 'drunk' ? s.believes : s.role;
  return game;
};
const firstNight = (...roles: Parameters<typeof table>) => {
  const game = know(table(...roles));
  startNight(game, ALL, rng);
  return game;
};
const stepOf = (game: Game, role: RoleId): Step => nightSteps(game).find((s) => s.type === 'role' && s.role === role)!;
const say = (game: Game, role: RoleId, answer: Partial<Answer>) => explain(game, stepOf(game, role), { ...blankAnswer(), ...answer });
const until = (game: Game, test: (step: Step) => boolean) => {
  for (let i = 0; i < 40 && !test(currentStep(game)); i++) {
    const step = currentStep(game);
    if (choiceOf(game, step)) game.night.answers[step.key] = fillAnswer(game, step, { ...game.night.answers[step.key]!, targets: randomTargets(game, step, rng) }, ALL, rng);
    finishStep(game, ALL, rng);
  }
  return currentStep(game);
};

describe('why an answer is what it is', () => {
  it('Fortune Teller: the Demon, the red herring, the Recluse, or nobody', () => {
    const game = firstNight('fortuneteller', 'recluse', 'chef', 'monk', 'imp');
    setHerring(game, 's2');
    expect(say(game, 'fortuneteller', { targets: ['s4', 's3'], yes: true })).toEqual({ right: true, text: 'True. P4 is the Demon.' });
    expect(say(game, 'fortuneteller', { targets: ['s2', 's3'], yes: true })?.text).toBe('True. P2 is the red herring, who always looks like the Demon to them.');
    expect(say(game, 'fortuneteller', { targets: ['s1', 's3'], yes: true, registers: { recluse: true, spy: false } })?.text).toBe('True. P1 is the Recluse, and passes for the Demon here.');
    expect(say(game, 'fortuneteller', { targets: ['s1', 's3'], yes: false })?.text).toBe('True. Neither of them is the Demon.');
    expect(say(game, 'fortuneteller', { targets: ['s4', 's3'], yes: false })).toEqual({ right: false, text: 'False because you chose so. The true answer is yes. P4 is the Demon.' });
    expect(say(game, 'fortuneteller', { targets: ['s4'] })).toBeNull();
  });

  it('says who is poisoned or drunk when the answer is wrong on purpose', () => {
    const game = firstNight('drunk', 'chef', 'monk', 'poisoner', 'imp');
    seat(game, 0).believes = 'empath';
    expect(say(game, 'empath', { number: 0 })).toEqual({ right: false, text: 'False on purpose, because P0 is the Drunk. The true number is 1.' });
    expect(say(game, 'empath', { number: 1 })?.text).toMatch(/^True, even though P0 is the Drunk\. Their living neighbors are/);
    placeToken(game, 's1', 'poisoned', 'poisoner');
    expect(say(game, 'chef', { number: 0 })?.text).toBe('False on purpose, because P1 is poisoned. The true number is 1.');
  });

  it('Chef and Empath: names the players it is about', () => {
    const game = firstNight('chef', 'empath', 'recluse', 'poisoner', 'imp');
    expect(say(game, 'chef', { number: 1 })?.text).toBe('True. Evil neighbors: P3 and P4.');
    expect(say(game, 'chef', { number: 2, registers: { recluse: true, spy: false } })?.text).toBe('True. Evil neighbors: P2 and P3, P3 and P4. P2 is the Recluse, and passes for evil here.');
    expect(say(game, 'empath', { number: 0 })?.text).toBe('True. Their living neighbors are P0, who is good, and P2, who is good.');
    expect(say(game, 'empath', { number: 1, registers: { recluse: true, spy: false } })?.text).toContain('P2 is the Recluse, and passes for evil here.');
    const quiet = firstNight('chef', 'imp', 'monk', 'poisoner', 'empath');
    expect(say(quiet, 'chef', { number: 0 })?.text).toBe('True. No two evil players sit next to each other.');
  });

  it('two players and a character: who has it, and who is only there to confuse', () => {
    const game = firstNight('washerwoman', 'librarian', 'monk', 'saint', 'poisoner', 'chef', 'imp');
    expect(say(game, 'washerwoman', { role: 'monk', targets: ['s2', 's6'] })?.text).toBe('True. P2 is the Monk. P6, the Imp, is only there to confuse.');
    expect(say(game, 'washerwoman', { role: 'monk', targets: ['s3', 's6'] })).toEqual({ right: false, text: 'False because you chose so. Really, P3 is the Saint and P6 is the Imp.' });
    expect(say(game, 'librarian', { none: true })?.text).toBe('False because you chose so. Really, P3 is the Saint.');
    expect(say(game, 'washerwoman', { role: 'monk', targets: ['s2'] })).toBeNull();
    const none = firstNight('librarian', 'chef', 'monk', 'poisoner', 'imp');
    expect(say(none, 'librarian', { none: true })?.text).toBe('True. There are no Outsiders in this game.');
  });

  it('agrees with what the app picks by itself, at every kind of table', () => {
    let seen = 0;
    for (let seed = 1; seed <= 160; seed++) {
      const random = seededRng(seed);
      const game = table(...Array.from({ length: 5 + (seed % 11) }, () => 'imp' as RoleId));
      for (const s of players(game)) s.role = null;
      game.bag = [];
      dealBag(game, ALL, ALL, random);
      know(game);
      startNight(game, ALL, random);
      for (let i = 0; i < 60 && currentStep(game).type !== 'dawn'; i++) {
        const step = currentStep(game);
        if (choiceOf(game, step)) game.night.answers[step.key] = fillAnswer(game, step, { ...game.night.answers[step.key]!, targets: randomTargets(game, step, random) }, ALL, random);
        const answer = game.night.answers[step.key];
        const reason = givesInfo(step) && answer ? explain(game, step, answer) : null;
        if (reason) {
          seen++;
          expect(reason.right, `seed ${seed}: ${step.key} ${reason.text}`).toBe(!step.impaired);
          expect(reason.text).not.toMatch(/undefined|null|nobody yet/);
        }
        finishStep(game, ALL, random);
      }
    }
    expect(seen).toBeGreaterThan(300);
  });
});

describe('what to do in the room', () => {
  it('has something to say in every turn, and names who it is about', () => {
    for (const cycle of [1, 2]) {
      const game = firstNight('washerwoman', 'fortuneteller', 'butler', 'poisoner', 'spy', 'monk', 'undertaker', 'ravenkeeper', 'imp');
      if (cycle === 2) {
        until(game, (s) => s.type === 'dawn');
        startDay(game);
        execute(game, 's0', 'vote');
        startNight(game, ALL, rng);
        placeToken(game, 's5', 'protected', 'monk');
      }
      for (const step of nightSteps(game))
        for (const phase of ['wake', 'tell', 'sleep'] as const) {
          const cue = cueFor(game, step, phase);
          if (step.type === 'dusk' || step.type === 'dawn') expect(cue).toBeNull();
          else for (const id of step.seats) expect(cue).toContain(game.seats.find((s) => s.id === id)!.name);
        }
    }
  });

  it('waits for the last player to sleep before the next one is woken to see who they are', () => {
    const game = table('chef', 'empath', 'monk', 'poisoner', 'imp');
    startNight(game, ALL, rng);
    const [first, second] = nightSteps(game).filter((s) => s.type === 'character');
    expect(cueFor(game, first!, 'wake')).toBe('Wake P0 and show them who they are.');
    finishStep(game, ALL, rng);
    finishStep(game, ALL, rng);
    expect(cueFor(game, second!, 'wake')).toBe('Wait until P0 has closed their eyes. Then wake P1 and show them who they are.');
  });

  it('says what a choice does, and when it does nothing', () => {
    const game = firstNight('drunk', 'butler', 'chef', 'poisoner', 'imp');
    seat(game, 0).believes = 'chef';
    expect(effectOf(game, stepOf(game, 'poisoner'), { ...blankAnswer(), targets: ['s2'] })).toContain('P2 is poisoned');
    expect(effectOf(game, stepOf(game, 'butler'), { ...blankAnswer(), targets: ['s2'] })).toBe('Tomorrow, P1 may only vote when P2 does.');
    placeToken(game, 's3', 'poisoned', 'poisoner');
    expect(effectOf(game, stepOf(game, 'poisoner'), { ...blankAnswer(), targets: ['s2'] })).toBe('P3 is poisoned, so nothing happens to P2.');
    expect(effectOf(game, stepOf(game, 'poisoner'), blankAnswer())).toBeNull();
  });
});

describe('skipping a turn', () => {
  it('does nothing except move on, and says so in the history', () => {
    const game = firstNight('washerwoman', 'chef', 'monk', 'saint', 'butler', 'poisoner', 'imp');
    finishStep(game, ALL, rng);
    expect(currentStep(game).type).toBe('minions');
    skipStep(game, ALL, rng);
    expect(game.log[0]!.text).toBe('Skipped the Minions, P5. P5 does not learn who the Demon is.');
    expect(wasSkipped(game, 'minions')).toBe(true);
    while (currentStep(game).type !== 'dawn') skipStep(game, ALL, rng);
    expect(game.seats.flatMap((s) => s.tokens)).toEqual([]);
    expect(game.log.every((l) => l.text.startsWith('Skipped'))).toBe(true);
    expect(game.log).toHaveLength(6);
  });

  it('kills nobody, tells nobody, and leaves the characters unknown', () => {
    const game = table('chef', 'empath', 'monk', 'poisoner', 'imp');
    startNight(game, ALL, rng);
    finishStep(game, ALL, rng);
    skipStep(game, ALL, rng);
    expect(game.log[0]!.text).toBe('Skipped P0. P0 does not learn who they are.');
    expect(knowsCharacter(seat(game, 0))).toBe(false);
    until(game, (s) => s.type === 'dawn');
    startDay(game);
    startNight(game, ALL, rng);
    until(game, (s) => s.role === 'imp');
    game.night.answers[currentStep(game).key]!.targets = ['s0'];
    skipStep(game, ALL, rng);
    expect(game.night.deaths).toEqual([]);
    expect(nightSteps(game).filter((s) => s.role === 'imp')).toHaveLength(1);
  });

  it('can be made up for', () => {
    const game = firstNight('washerwoman', 'chef', 'monk', 'saint', 'butler', 'poisoner', 'imp');
    until(game, (s) => s.role === 'washerwoman');
    const { key } = currentStep(game);
    skipStep(game, ALL, rng);
    expect(currentStep(game).key).not.toBe(key);
    goToStep(game, key, ALL, rng);
    unskipStep(game, key);
    expect(wasSkipped(game, key)).toBe(false);
    expect(game.log.some((l) => l.text.startsWith('Skipped'))).toBe(false);
    finishStep(game, ALL, rng);
    expect(game.log.some((l) => l.text.includes('saw'))).toBe(true);
    expect(seat(game, 0).tokens).toEqual([]);
    expect(game.seats.flatMap((s) => s.tokens).filter((t) => t.source === 'washerwoman')).toHaveLength(2);
  });

  it('does not bring a new Demon back every night', () => {
    const game = firstNight('washerwoman', 'chef', 'monk', 'scarletwoman', 'butler', 'empath', 'imp');
    until(game, (s) => s.type === 'dawn');
    startDay(game);
    execute(game, 's6', 'vote');
    expect(game.pendingDemon).toBe('s3');
    startNight(game, ALL, rng);
    until(game, (s) => s.type === 'become');
    const { key } = currentStep(game);
    skipStep(game, ALL, rng);
    expect(game.pendingDemon).toBeNull();
    expect(currentStep(game).role).toBe('imp');
    goToStep(game, key, ALL, rng);
    unskipStep(game, key);
    expect(game.pendingDemon).toBe('s3');
    expect(currentStep(game).key).toBe(key);
  });

  it('works for games saved before turns could be skipped', () => {
    const game = firstNight('washerwoman', 'chef', 'monk', 'poisoner', 'imp');
    expect('skipped' in game.night).toBe(false);
    expect(wasSkipped(game, 'minions')).toBe(false);
    expect(() => unskipStep(game, 'minions')).not.toThrow();
  });
});

describe('the night ahead', () => {
  it('lists everybody who wakes, in order', () => {
    const game = firstNight('washerwoman', 'chef', 'monk', 'saint', 'butler', 'poisoner', 'imp');
    finishStep(game, ALL, rng);
    skipStep(game, ALL, rng);
    finishStep(game, ALL, rng);
    const list = tonight(game, currentStep(game).key);
    expect(list.map((t) => t.title)).toEqual(['Minions', 'Demon', 'Poisoner', 'Washerwoman', 'Chef', 'Butler']);
    expect(list.map((t) => t.state)).toEqual(['skipped', 'done', 'now', 'later', 'later', 'later']);
  });

  it('puts everybody who has to see their character in one line', () => {
    const game = table('chef', 'empath', 'monk', 'poisoner', 'imp');
    startNight(game, ALL, rng);
    expect(tonight(game, 'dusk')[0]).toMatchObject({ title: 'Everyone', who: '5 players, one by one', state: 'later' });
  });

  it('explains why the Undertaker sleeps, and that the Ravenkeeper only wakes when they die', () => {
    const game = firstNight('undertaker', 'chef', 'ravenkeeper', 'poisoner', 'empath', 'monk', 'imp');
    until(game, (s) => s.type === 'dawn');
    startDay(game);
    const quiet = structuredClone(game);
    startNight(quiet, ALL, rng);
    const list = tonight(quiet, 'dusk');
    expect(list.map((t) => t.title)).toEqual(['Poisoner', 'Monk', 'Imp', 'Ravenkeeper', 'Empath', 'Undertaker']);
    expect(list.find((t) => t.title === 'Undertaker')).toMatchObject({ state: 'asleep', note: 'Sleeps, because nobody was executed' });
    expect(list.find((t) => t.title === 'Ravenkeeper')).toMatchObject({ state: 'asleep', note: 'Only if they die tonight' });
    execute(game, 's1', 'vote');
    startNight(game, ALL, rng);
    expect(tonight(game, 'dusk').find((t) => t.title === 'Undertaker')!.state).toBe('later');
  });
});

describe('words for everything', () => {
  it('covers all characters, short enough to read in the middle of a game, without emojis', () => {
    for (const id of ROLE_IDS) {
      expect(RUN[id].length).toBeGreaterThan(0);
      expect(RUN[id].length).toBeLessThanOrEqual(2);
    }
    for (const line of [...Object.values(RUN), ...Object.values(MEETING)].flat()) {
      expect(line.length, line).toBeLessThanOrEqual(150);
      expect(line).toMatch(/[.]$/);
      expect(line).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it('collects the signs on the table, each once', () => {
    const game = firstNight('washerwoman', 'chef', 'monk', 'poisoner', 'imp');
    game.seats.forEach((s) => (s.tokens = []));
    placeToken(game, 's1', 'poisoned', 'poisoner');
    placeToken(game, 's2', 'protected', 'monk', { void: true });
    placeToken(game, 's0', 'protected', 'monk', { void: true });
    const signs = signsOn(game);
    expect(signs.map((s) => s.who)).toEqual(['P0 and P2', 'P1']);
    expect(meaningOf(signs[0]!.token)).toContain('No effect');
    expect(meaningOf(signs[1]!.token)).not.toContain('No effect');
  });

  it('sums up a turn that is over', () => {
    const game = firstNight('washerwoman', 'fortuneteller', 'librarian', 'poisoner', 'imp');
    expect(recap(game, stepOf(game, 'poisoner'), { ...blankAnswer(), targets: ['s1'] })).toBe('They chose P1.');
    expect(recap(game, stepOf(game, 'fortuneteller'), { ...blankAnswer(), targets: ['s1', 's4'], yes: true })).toBe('P1 and P4: yes.');
    expect(recap(game, stepOf(game, 'librarian'), { ...blankAnswer(), none: true })).toBe('They were shown that there are no Outsiders.');
    expect(skipNote(game, stepOf(game, 'poisoner'))).toBe('Nobody is poisoned tonight.');
  });

  it('knows a Demon who has just taken over', () => {
    const game = firstNight('washerwoman', 'chef', 'monk', 'scarletwoman', 'imp');
    becomeDemon(game, 's3');
    expect(signsOn(game).some((s) => meaningOf(s.token) === 'Has become the Demon.')).toBe(true);
  });
});
