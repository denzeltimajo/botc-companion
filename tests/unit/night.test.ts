import { describe, expect, it } from 'vitest';
import { explain } from '../../src/game/coach';
import { attackAsMade, cardsFor, fillAnswer, moveDeath, nightSteps, progress, relevantRegisters, type Step } from '../../src/game/night';
import {
  assignRole,
  createGame,
  currentStep,
  dealBag,
  dieByHand,
  finishStep,
  goToStep,
  markTold,
  newSeat,
  previousStep,
  rematch,
  skipCharacters,
  startDay,
  startNight,
  upcomingStep,
} from '../../src/game/game';
import { execute } from '../../src/game/day';
import { killSeat, placeToken, resolveAttack, reviveSeat } from '../../src/game/effects';
import { chefCount, demonAmong, empathCount, falseNumber, truePair, falsePair } from '../../src/game/readings';
import { seededRng } from '../../src/game/random';
import { teamOf } from '../../src/game/roles';
import { alivePlayers, knowsCharacter, players } from '../../src/game/seating';
import { generateBag } from '../../src/game/setup';
import type { Game, RoleId } from '../../src/game/types';
import { ALL, seat, table } from './helpers';

const plain = { recluse: false, spy: false };
/** The night's order of play. Showing characters comes first and has tests of its own. */
const keys = (game: Game) => nightSteps(game).filter((s) => s.type !== 'character').map((s) => (s.role && s.type === 'role' ? s.role : s.type));

/** Walks to a character's step, choosing the given targets along the way. */
function walkTo(game: Game, role: RoleId | 'dawn', choices: Partial<Record<RoleId, string[]>> = {}, seed = 7): Step {
  const rng = seededRng(seed);
  for (let i = 0; i < 40; i++) {
    const step = currentStep(game);
    if (step.role === role || step.type === role) return step;
    if (step.type === 'role' && step.role && choices[step.role]) choose(game, step, choices[step.role]!);
    finishStep(game, ALL, rng);
  }
  throw new Error(`never reached ${role}`);
}

function choose(game: Game, step: Step, targets: string[]) {
  const answer = { ...game.night.answers[step.key]!, targets };
  game.night.answers[step.key] = fillAnswer(game, step, answer, ALL, seededRng(3));
}

/** Night one, then a quiet day, then night two. */
function toNightTwo(game: Game, day?: (game: Game) => void) {
  startNight(game, ALL, seededRng(1));
  walkTo(game, 'dawn');
  finishStep(game, ALL, seededRng(1));
  startDay(game);
  if (day) day(game);
  startNight(game, ALL, seededRng(2));
}

describe('readings', () => {
  it('counts neighboring evil pairs around the whole circle', () => {
    expect(chefCount(table('imp', 'chef', 'monk', 'empath', 'baron'), plain)).toBe(1);
    expect(chefCount(table('imp', 'baron', 'spy', 'empath', 'chef'), plain)).toBe(2);
    expect(chefCount(table('imp', 'chef', 'baron', 'empath', 'monk'), plain)).toBe(0);
  });

  it('treats an empty chair as if it were not there', () => {
    expect(chefCount(table('imp', null, 'baron', 'empath', 'chef', 'monk'), plain)).toBe(1);
    expect(empathCount(table('imp', null, 'empath', 'chef', 'monk', 'baron'), 's2', plain)).toBe(1);
  });

  it('lets the Recluse and the Spy misregister only while they are healthy', () => {
    const game = table('empath', 'recluse', 'chef', 'imp', 'spy');
    expect(empathCount(game, 's0', { recluse: false, spy: false })).toBe(1);
    expect(empathCount(game, 's0', { recluse: true, spy: false })).toBe(2);
    expect(empathCount(game, 's0', { recluse: true, spy: true })).toBe(1);
    placeToken(game, 's1', 'poisoned', 'poisoner');
    expect(empathCount(game, 's0', { recluse: true, spy: true })).toBe(0);
  });

  it('skips dead neighbors for the Empath', () => {
    const game = table('empath', 'chef', 'imp', 'monk', 'saint', 'spy');
    expect(empathCount(game, 's0', plain)).toBe(1);
    seat(game, 1).alive = false;
    expect(empathCount(game, 's0', plain)).toBe(2);
  });

  it('answers the Fortune Teller for the Demon, the red herring and nobody else', () => {
    const game = table('fortuneteller', 'chef', 'imp', 'monk', 'recluse', 'spy');
    placeToken(game, 's3', 'herring', 'fortuneteller');
    expect(demonAmong(game, ['s1', 's2'], plain)).toBe(true);
    expect(demonAmong(game, ['s1', 's3'], plain)).toBe(true);
    expect(demonAmong(game, ['s1', 's5'], plain)).toBe(false);
    expect(demonAmong(game, ['s1', 's4'], plain)).toBe(false);
    expect(demonAmong(game, ['s1', 's4'], { recluse: true, spy: false })).toBe(true);
  });

  it('true pairs contain exactly the named character, false pairs never do', () => {
    for (let seed = 0; seed < 400; seed++) {
      const game = table('washerwoman', 'librarian', 'investigator', 'chef', 'drunk', 'butler', 'spy', 'recluse', 'imp');
      seat(game, 4).believes = 'monk';
      const rng = seededRng(seed);
      for (const [self, team, acting] of [
        ['s0', 'townsfolk', 'washerwoman'],
        ['s1', 'outsider', 'librarian'],
        ['s2', 'minion', 'investigator'],
      ] as const) {
        const real = truePair(game, self, team, plain, ALL, rng);
        expect(real.targets).toHaveLength(2);
        expect(real.targets).not.toContain(self);
        expect(game.seats.find((s) => s.id === real.targets[0])!.role).toBe(real.role);
        const wrong = falsePair(game, self, team, acting, ALL, rng);
        if (wrong.none) expect(team).toBe('outsider');
        else {
          expect(teamOf(wrong.role!)).toBe(team);
          expect(wrong.role).not.toBe(acting);
          expect(wrong.targets.map((id) => game.seats.find((s) => s.id === id)!.role)).not.toContain(wrong.role);
        }
      }
    }
  });

  it('tells the Librarian when there are no Outsiders', () => {
    const game = table('librarian', 'chef', 'monk', 'poisoner', 'imp');
    expect(truePair(game, 's0', 'outsider', plain, ALL, seededRng(1)).none).toBe(true);
  });

  it('never repeats the truth as a false number', () => {
    for (let truth = 0; truth <= 3; truth++)
      for (let seed = 0; seed < 50; seed++) expect(falseNumber(truth, 2, seededRng(seed))).not.toBe(truth);
  });
});

describe('showing everyone their character', () => {
  const opening = () => {
    const game = table('chef', 'drunk', null, 'poisoner', 'imp', 'saint', 'monk', 'virgin');
    seat(game, 1).believes = 'empath';
    game.bluffs = ['slayer', 'mayor', 'soldier'];
    return game;
  };
  const waking = (game: Game) => nightSteps(game).filter((s) => s.type === 'character').map((s) => s.seats[0]);
  const next = (game: Game) => finishStep(game, ALL, seededRng(1));

  it('opens night one with each player in turn, before anybody else wakes', () => {
    const game = opening();
    startNight(game, ALL, seededRng(1));
    expect(nightSteps(game).map((s) => s.type).slice(0, 10)).toEqual(['dusk', ...Array<string>(7).fill('character'), 'minions', 'demon']);
    next(game);
    const seen: unknown[] = [];
    while (currentStep(game).type === 'character') {
      const step = currentStep(game);
      expect(progress(nightSteps(game), step)).toEqual({ at: seen.length + 1, of: 7 });
      const cards = cardsFor(game, step, undefined);
      expect(cards).toHaveLength(1);
      expect(cards[0]).toMatchObject({ kind: 'role', lead: 'You are the', own: true });
      seen.push([step.seats[0], (cards[0] as { role: RoleId }).role]);
      next(game);
    }
    // The empty chair is passed over, and the Drunk is shown who they think they are.
    expect(seen).toEqual([['s0', 'chef'], ['s1', 'empath'], ['s3', 'poisoner'], ['s4', 'imp'], ['s5', 'saint'], ['s6', 'monk'], ['s7', 'virgin']]);
    expect(currentStep(game).type).toBe('minions');
    expect(progress(nightSteps(game), currentStep(game))).toEqual({ at: 2, of: keys(game).length });
    expect(players(game).every(knowsCharacter)).toBe(true);
  });

  it('happens once', () => {
    const game = opening();
    startNight(game, ALL, seededRng(1));
    startDay(game);
    startNight(game, ALL, seededRng(1));
    expect(waking(game)).toEqual([]);
  });

  it('leaves out anyone who has seen theirs, until it changes', () => {
    const game = opening();
    for (const id of ['s0', 's1', 's5']) markTold(game, id);
    assignRole(game, 's5', 'recluse', ALL, seededRng(1));
    startNight(game, ALL, seededRng(1));
    expect(waking(game)).toEqual(['s3', 's4', 's5', 's6', 's7']);
  });

  it('starts over with a new deal', () => {
    const game = opening();
    for (const s of players(game)) markTold(game, s.id);
    dealBag(game, ALL, ALL, seededRng(2));
    expect(players(game).some(knowsCharacter)).toBe(false);
  });

  it('remembers what a new Demon was told, once they were told', () => {
    const game = opening();
    for (const s of players(game)) markTold(game, s.id);
    toNightTwo(game);
    const imp = walkTo(game, 'imp');
    choose(game, imp, ['s4']);
    next(game);
    const heir = game.seats.find((s) => s.role === 'imp' && s.alive)!;
    expect(heir.id).toBe('s3');
    expect(heir.told).toBe('poisoner');
    expect(currentStep(game).type).toBe('become');
    next(game);
    expect(heir.told).toBe('imp');
  });

  it('can be skipped before it starts or part of the way through', () => {
    const early = opening();
    startNight(early, ALL, seededRng(1));
    skipCharacters(early, ALL, seededRng(1));
    // Everyone still has to close their eyes.
    expect(currentStep(early).type).toBe('dusk');
    next(early);
    expect(currentStep(early).type).toBe('minions');

    const midway = opening();
    startNight(midway, ALL, seededRng(1));
    for (let i = 0; i < 3; i++) next(midway);
    expect(currentStep(midway).seats).toEqual(['s3']);
    skipCharacters(midway, ALL, seededRng(1));
    expect(currentStep(midway).type).toBe('minions');
    expect(players(midway).every(knowsCharacter)).toBe(true);
    previousStep(midway, ALL, seededRng(1));
    expect(currentStep(midway).seats).toEqual(['s7']);
  });

  it('goes straight to the first character at a table of five', () => {
    const game = table('chef', 'empath', 'monk', 'poisoner', 'imp');
    startNight(game, ALL, seededRng(1));
    for (let i = 0; i < 6; i++) next(game);
    expect(currentStep(game).role).toBe('poisoner');
  });
});

describe('night order', () => {
  it('follows the first night order and skips evil info at small tables', () => {
    const small = table('empath', 'chef', 'monk', 'poisoner', 'imp');
    startNight(small, ALL, seededRng(1));
    expect(keys(small)).toEqual(['dusk', 'poisoner', 'chef', 'empath', 'dawn']);

    const large = table('empath', 'chef', 'washerwoman', 'fortuneteller', 'butler', 'spy', 'imp');
    startNight(large, ALL, seededRng(1));
    expect(keys(large)).toEqual(['dusk', 'minions', 'demon', 'washerwoman', 'chef', 'empath', 'fortuneteller', 'butler', 'spy', 'dawn']);
  });

  it('wakes a Drunk as the character they believe they are', () => {
    const game = table('drunk', 'chef', 'monk', 'poisoner', 'imp');
    seat(game, 0).believes = 'empath';
    startNight(game, ALL, seededRng(1));
    const step = nightSteps(game).find((s) => s.role === 'empath')!;
    expect(step.seats).toEqual(['s0']);
    expect(step.impaired).toBe(true);
  });

  it('follows the later night order, with the Undertaker only after an execution', () => {
    const quiet = table('empath', 'undertaker', 'monk', 'fortuneteller', 'butler', 'poisoner', 'spy', 'imp');
    toNightTwo(quiet);
    expect(keys(quiet)).toEqual(['dusk', 'poisoner', 'monk', 'imp', 'empath', 'fortuneteller', 'butler', 'spy', 'dawn']);

    const busy = table('empath', 'undertaker', 'monk', 'saint', 'butler', 'poisoner', 'spy', 'chef', 'imp');
    toNightTwo(busy, (g) => execute(g, 's7', 'vote'));
    expect(keys(busy)).toContain('undertaker');
    const step = walkTo(busy, 'undertaker');
    expect(busy.night.answers[step.key]!.role).toBe('chef');
  });
});

describe('changing things by hand in the middle of a night', () => {
  it('moves on when the current step disappears, instead of starting the night over', () => {
    const game = table('empath', 'chef', 'monk', 'poisoner', 'butler', 'imp');
    startNight(game, ALL, seededRng(1));
    walkTo(game, 'empath');
    seat(game, 0).role = 'saint';
    expect(currentStep(game).role).toBe('butler');
    seat(game, 4).alive = false;
    expect(currentStep(game).type).toBe('dawn');
  });

  it('explains a reading that names a character nobody holds', () => {
    const game = table('washerwoman', 'spy', 'monk', 'chef', 'imp');
    startNight(game, ALL, seededRng(1));
    const step = nightSteps(game).find((s) => s.role === 'washerwoman')!;
    const answer = { ...blank(), role: 'empath' as const, targets: ['s1', 's2'] };
    expect(explain(game, step, answer)?.text).toBe('True. P1 is the Spy, and passes for the Empath here. P2, the Monk, is only there to confuse.');
    expect(explain(game, step, { ...answer, role: 'monk' })?.text).toBe('True. P2 is the Monk. P1, the Spy, is only there to confuse.');
  });
});

describe('kills', () => {
  it('poison, protection and the Soldier stop the Imp; the Monk does not protect against a later night', () => {
    const game = table('monk', 'soldier', 'chef', 'poisoner', 'empath', 'imp');
    game.stage = 'night';
    expect(resolveAttack(game, 's5', 's2')).toEqual({ kind: 'dies' });
    expect(resolveAttack(game, 's5', 's1')).toEqual({ kind: 'none', why: 'soldier' });
    placeToken(game, 's1', 'poisoned', 'poisoner');
    expect(resolveAttack(game, 's5', 's1')).toEqual({ kind: 'dies' });
    placeToken(game, 's2', 'protected', 'monk');
    expect(resolveAttack(game, 's5', 's2')).toEqual({ kind: 'none', why: 'protected' });
    placeToken(game, 's4', 'protected', 'monk', { void: true });
    expect(resolveAttack(game, 's5', 's4')).toEqual({ kind: 'dies' });
    placeToken(game, 's5', 'poisoned', 'poisoner');
    expect(resolveAttack(game, 's5', 's2')).toEqual({ kind: 'none', why: 'impaired' });
  });

  it('kills a Drunk who thinks they are the Soldier', () => {
    const game = table('drunk', 'chef', 'monk', 'poisoner', 'imp');
    seat(game, 0).believes = 'soldier';
    expect(resolveAttack(game, 's4', 's0')).toEqual({ kind: 'dies' });
  });

  it('drops a victim from the rest of the night and wakes the Ravenkeeper', () => {
    const game = table('empath', 'ravenkeeper', 'chef', 'monk', 'baron', 'imp');
    toNightTwo(game);
    walkTo(game, 'imp', { monk: ['s2'] });
    choose(game, currentStep(game), ['s1']);
    finishStep(game, ALL, seededRng(1));
    expect(currentStep(game).role).toBe('ravenkeeper');
    choose(game, currentStep(game), ['s4']);
    expect(game.night.answers[currentStep(game).key]!.role).toBe('baron');
    expect(seat(game, 1).alive).toBe(false);
    expect(seat(game, 1).shownDead).toBe(false);

    const other = table('empath', 'ravenkeeper', 'chef', 'monk', 'baron', 'imp');
    toNightTwo(other);
    walkTo(other, 'imp', { monk: ['s2'] });
    choose(other, currentStep(other), ['s0']);
    finishStep(other, ALL, seededRng(1));
    expect(keys(other)).not.toContain('empath');
    expect(keys(other)).not.toContain('ravenkeeper');
  });

  it('ends the poison when the Poisoner dies', () => {
    const game = table('empath', 'chef', 'monk', 'poisoner', 'saint', 'imp');
    toNightTwo(game);
    walkTo(game, 'imp', { poisoner: ['s0'], monk: ['s1'] });
    expect(nightSteps(game).find((s) => s.role === 'empath')!.impaired).toBe(true);
    choose(game, currentStep(game), ['s3']);
    finishStep(game, ALL, seededRng(1));
    expect(nightSteps(game).find((s) => s.role === 'empath')!.impaired).toBe(false);
  });

  it('passes the Demon to a Minion once, and does not let the new Imp kill the same night', () => {
    const game = table('empath', 'chef', 'monk', 'spy', 'saint', 'butler', 'imp');
    toNightTwo(game);
    walkTo(game, 'imp', { monk: ['s1'] });
    choose(game, currentStep(game), ['s6']);
    finishStep(game, ALL, seededRng(1));
    expect(seat(game, 6).alive).toBe(false);
    expect(seat(game, 3).role).toBe('imp');
    expect(currentStep(game)).toMatchObject({ type: 'become', seats: ['s3'] });
    finishStep(game, ALL, seededRng(1));
    expect(game.pendingDemon).toBeNull();
    expect(keys(game).filter((k) => k === 'imp')).toHaveLength(1);
    expect(keys(game)).not.toContain('spy');
    walkTo(game, 'dawn');
    startDay(game);
    startNight(game, ALL, seededRng(5));
    expect(nightSteps(game).filter((s) => s.role === 'imp').map((s) => s.seats[0])).toEqual(['s3']);
  });

  it('always passes to a healthy Scarlet Woman when five or more are alive', () => {
    const game = table('empath', 'chef', 'monk', 'spy', 'scarletwoman', 'butler', 'imp');
    expect(resolveAttack(game, 's6', 's6')).toEqual({ kind: 'passes', heirs: ['s4'], forced: true });
    placeToken(game, 's4', 'poisoned', 'poisoner');
    expect(resolveAttack(game, 's6', 's6')).toEqual({ kind: 'passes', heirs: ['s3', 's4'], forced: false });
  });

  it('tells a Scarlet Woman who took over during the day before she kills', () => {
    const game = table('empath', 'chef', 'monk', 'scarletwoman', 'saint', 'butler', 'imp');
    toNightTwo(game, (g) => execute(g, 's6', 'vote'));
    expect(keys(game).slice(0, 5)).toEqual(['dusk', 'monk', 'become', 'imp', 'empath']);
    walkTo(game, 'imp', { monk: ['s1'] });
    expect(keys(game).filter((k) => k === 'become')).toHaveLength(1);
  });

  it('may send the Mayor’s death elsewhere', () => {
    const game = table('mayor', 'chef', 'soldier', 'spy', 'imp');
    const attack = resolveAttack(game, 's4', 's0');
    expect(attack).toEqual({ kind: 'mayor', candidates: ['s1', 's3'] });
  });
});

describe('cards', () => {
  it('shows pairs in seat order, so the real match cannot be read from the position', () => {
    const firsts = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      const game = table('chef', 'washerwoman', 'monk', 'poisoner', 'imp');
      startNight(game, ALL, seededRng(seed));
      walkTo(game, 'washerwoman', {}, seed);
      const answer = game.night.answers['washerwoman:s1']!;
      const card = cardsFor(game, currentStep(game), answer).at(-1)!;
      if (card.kind !== 'seats') throw new Error('expected seats');
      expect([...card.seats].sort()).toEqual(card.seats);
      firsts.add(card.seats.indexOf(answer.targets[0]!));
    }
    expect(firsts.size).toBe(2);
  });

  it('only offers misregister switches that change the result', () => {
    const game = table('empath', 'recluse', 'chef', 'monk', 'imp');
    startNight(game, ALL, seededRng(1));
    const step = nightSteps(game).find((s) => s.role === 'empath')!;
    const answer = fillAnswer(game, step, { ...blank(), truthful: true }, ALL, seededRng(1));
    expect(relevantRegisters(game, step, answer)).toEqual(['recluse']);
    const chef = nightSteps(game).find((s) => s.role === 'chef')!;
    expect(relevantRegisters(game, chef, fillAnswer(game, chef, blank(), ALL, seededRng(1)))).toEqual([]);
  });
});

const blank = () => ({
  targets: [],
  role: null,
  number: null,
  yes: null,
  none: false,
  truthful: true,
  registers: { recluse: false, spy: false },
  bounce: null,
  heir: null,
});

describe('whole nights', () => {
  it('never gets stuck, over hundreds of random games', () => {
    for (let seed = 0; seed < 250; seed++) {
      const rng = seededRng(seed);
      const game = createGame(Array.from({ length: 5 + (seed % 11) }, (_, i) => newSeat('player', `P${i}`)));
      game.bag = generateBag(game.seats.length, ALL, rng);
      dealBag(game, ALL, ALL, rng);
      for (let night = 0; night < 4 && alivePlayers(game).length > 2; night++) {
        startNight(game, ALL, rng);
        let guard = 0;
        while (currentStep(game).type !== 'dawn') {
          const step = currentStep(game);
          const all = players(game).map((s) => s.id);
          if (step.type === 'role') choose(game, step, [all[Math.floor(rng() * all.length)]!, all[0]!].slice(0, step.role === 'fortuneteller' ? 2 : 1));
          cardsFor(game, step, game.night.answers[step.key]);
          finishStep(game, ALL, rng);
          if (++guard > 40) throw new Error(`stuck on seed ${seed}`);
        }
        const order = nightSteps(game).map((s) => s.key);
        expect(new Set(order).size).toBe(order.length);
        startDay(game);
        const living = alivePlayers(game);
        if (living.length > 3) killSeat(game, living[Math.floor(rng() * living.length)]!.id);
        expect(game.seats.filter((s) => s.role === 'imp' && s.alive).length).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('what the Demon learns on the first night', () => {
  /** Plays up to the moment the Demon is woken, and returns what they are shown. */
  const shown = (count: number, seed: number, guide: (bag: RoleId[]) => ReadonlySet<RoleId> = () => ALL, tellEvil = false) => {
    const rng = seededRng(seed);
    const game = createGame(Array.from({ length: count }, (_, i) => ({ ...newSeat('player', `P${i}`), id: `s${i}` })));
    game.bag = generateBag(count, ALL, rng);
    const enabled = guide(game.bag);
    dealBag(game, ALL, enabled, rng);
    game.tellEvil = tellEvil;
    startNight(game, enabled, rng);
    skipCharacters(game, enabled, rng);
    for (let guard = 0; currentStep(game).type !== 'demon' && currentStep(game).type !== 'dawn' && guard < 40; guard++) finishStep(game, enabled, rng);
    return { game, cards: currentStep(game).type === 'demon' ? cardsFor(game, currentStep(game), undefined) : [] };
  };
  const expectThree = (game: Game, cards: ReturnType<typeof cardsFor>, what: string) => {
    const card = cards.at(-1);
    if (card?.kind !== 'roles') throw new Error(`${what}: the three characters are missing`);
    expect([what, new Set(card.roles).size]).toEqual([what, 3]);
    const taken = players(game).flatMap((s) => [s.role, s.believes]);
    for (const role of card.roles) expect([what, role, ['townsfolk', 'outsider'].includes(teamOf(role)), taken.includes(role), role === 'drunk']).toEqual([what, role, true, false, false]);
  };

  it('always ends with three good characters that nobody has', () => {
    for (let count = 7; count <= 15; count++) for (let seed = 1; seed <= 25; seed++) {
      const { game, cards } = shown(count, seed);
      expect(cards[0]).toMatchObject({ kind: 'seats' });
      expectThree(game, cards, `${count} players, seed ${seed}`);
    }
  });

  it('is still three when the players’ guide lists nothing but the characters in play', () => {
    for (let count = 7; count <= 15; count++) for (let seed = 1; seed <= 10; seed++) {
      const { game, cards } = shown(count, seed, (bag) => new Set(bag));
      expectThree(game, cards, `${count} players, seed ${seed}`);
    }
  });

  it('takes them from the guide as long as it has enough', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const spare: RoleId[] = ['soldier', 'saint', 'mayor', 'recluse'];
      const { game, cards } = shown(8, seed, (bag) => new Set([...bag, ...spare]));
      const card = cards.at(-1);
      const left = spare.filter((id) => !players(game).some((s) => s.role === id || s.believes === id));
      if (card?.kind === 'roles' && left.length >= 3) for (const role of card.roles) expect(left).toContain(role);
    }
  });

  it('is nothing with five or six players, unless the storyteller decides to tell them', () => {
    for (const count of [5, 6]) for (let seed = 1; seed <= 10; seed++) {
      expect(shown(count, seed).cards).toEqual([]);
      const { game, cards } = shown(count, seed, undefined, true);
      expectThree(game, cards, `${count} players, seed ${seed}`);
      expect(rematch(game).tellEvil).toBe(true);
    }
  });

  it('is corrected when characters have changed hands since they were dealt', () => {
    const { game } = shown(8, 3);
    const [bluff] = game.bluffs;
    seat(game, players(game).findIndex((s) => s.role !== 'imp' && teamOf(s.role!) === 'townsfolk')).role = bluff!;
    goToStep(game, currentStep(game).key, ALL, seededRng(1));
    expectThree(game, cardsFor(game, currentStep(game), undefined), 'after a swap');
  });
});

describe('the Mayor’s death lands on the Ravenkeeper', () => {
  const CAST: RoleId[] = ['mayor', 'ravenkeeper', 'imp', 'empath', 'poisoner', 'fortuneteller', 'butler', 'spy'];
  /** The Demon has pointed at the Mayor on the second night, and the storyteller is about to go on. */
  const attacked = (bounce: string | null, cast: RoleId[] = CAST) => {
    const rng = seededRng(4);
    const game = table(...cast);
    for (const s of players(game)) s.told = s.role;
    if (cast[1] === 'drunk') seat(game, 1).believes = 'ravenkeeper';
    startNight(game, ALL, rng);
    game.stage = 'day';
    startNight(game, ALL, rng);
    const go = (until: string) => {
      for (let guard = 0; guard < 20 && (currentStep(game).role ?? currentStep(game).type) !== until && currentStep(game).type !== 'dawn'; guard++) finishStep(game, ALL, rng);
      return currentStep(game);
    };
    const step = go('imp');
    game.night.answers[step.key] = { ...fillAnswer(game, step, { ...game.night.answers[step.key]!, targets: ['s0'] }, ALL, rng), bounce };
    return { game, rng, go, imp: step };
  };
  /** Everybody who still gets a turn, in order. */
  const rest = (game: Game, rng: () => number) => {
    const turns: string[] = [];
    for (let guard = 0; guard < 20 && currentStep(game).type !== 'dawn'; guard++) {
      turns.push(currentStep(game).role ?? currentStep(game).type);
      finishStep(game, ALL, rng);
    }
    return turns;
  };
  const learns = (game: Game, rng: () => number, target: string) => {
    const step = currentStep(game);
    expect(step.role).toBe('ravenkeeper');
    const answer = fillAnswer(game, step, { ...game.night.answers[step.key]!, registers: plain, targets: [target] }, ALL, rng);
    game.night.answers[step.key] = answer;
    return cardsFor(game, step, answer).at(-1);
  };

  it('wakes them next, and shows them who they point at', () => {
    for (const target of ['s0', 's1', 's2', 's4', 's7']) {
      const { game, rng } = attacked('s1');
      finishStep(game, ALL, rng);
      expect([seat(game, 0).alive, seat(game, 1).alive]).toEqual([true, false]);
      expect(learns(game, rng, target)).toMatchObject({ kind: 'role', role: seat(game, Number(target[1])).role });
    }
  });

  it('wakes them as well when the storyteller moves the death by hand, however late it is', () => {
    for (const later of ['empath', 'fortuneteller', 'butler', 'spy', 'dawn']) {
      const { game, rng, go } = attacked(null);
      go(later);
      const waiting = rest(structuredClone(game), rng);
      reviveSeat(game, 's0');
      dieByHand(game, 's1', ALL, rng);
      expect([later, currentStep(game).role]).toEqual([later, 'ravenkeeper']);
      expect(learns(game, rng, 's4')).toMatchObject({ kind: 'role', lead: 'P4 is the', role: 'poisoner' });
      // Whoever was interrupted still gets their turn, and nobody gets a second one.
      expect([later, rest(game, rng)]).toEqual([later, ['ravenkeeper', ...waiting]]);
      expect(game.night.deaths).toEqual(['s1']);
    }
  });

  it('can still be decided when the storyteller goes back to the Demon', () => {
    const { game, rng, go, imp } = attacked(null);
    go('fortuneteller');
    goToStep(game, imp.key, ALL, rng);
    const answer = game.night.answers[imp.key]!;
    expect(attackAsMade(game, imp, answer)).toMatchObject({ kind: 'mayor', candidates: expect.arrayContaining(['s1', 's3']) });
    moveDeath(game, imp, 's1');
    expect([seat(game, 0).alive, seat(game, 1).alive, game.night.deaths]).toEqual([true, false, ['s1']]);
    expect(upcomingStep(game).role).toBe('ravenkeeper');
    // And back again.
    moveDeath(game, imp, 's0');
    expect([seat(game, 0).alive, seat(game, 1).alive, game.night.deaths]).toEqual([false, true, ['s0']]);
    expect(upcomingStep(game).role).toBe('fortuneteller');
  });

  it('does not wake them early, twice, or when they live after all', () => {
    const early = attacked('s1');
    dieByHand(early.game, 's1', ALL, early.rng);
    expect(currentStep(early.game).role).toBe('imp');
    expect(rest(early.game, early.rng).filter((role) => role === 'ravenkeeper')).toHaveLength(1);

    const saved = attacked(null);
    saved.go('empath');
    dieByHand(saved.game, 's1', ALL, saved.rng);
    reviveSeat(saved.game, 's1');
    expect(rest(saved.game, saved.rng)).toEqual(['empath', 'fortuneteller', 'butler', 'spy']);
  });

  it('wakes a Drunk who believes they are the Ravenkeeper, with a wrong answer', () => {
    const { game, rng, go } = attacked(null, ['mayor', 'drunk', 'imp', 'empath', 'poisoner', 'fortuneteller', 'butler', 'spy']);
    go('fortuneteller');
    reviveSeat(game, 's0');
    dieByHand(game, 's1', ALL, rng);
    const card = learns(game, rng, 's4');
    expect(card).toMatchObject({ kind: 'role', lead: 'P4 is the' });
    expect(card).not.toMatchObject({ role: 'poisoner' });
  });
});
