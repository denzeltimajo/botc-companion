import { describe, expect, it } from 'vitest';
import type { ShowCard } from '../../src/game/cards';
import { butlerNote, checkWin, execute, nominationVerdict, slayerShot, resolveShot } from '../../src/game/day';
import { killSeat, placeToken, resolveAttack } from '../../src/game/effects';
import { EXAMPLES } from '../../src/game/examples';
import { createGame, newSeat, startNight } from '../../src/game/game';
import { blankAnswer, cardsFor, commitStep, fillAnswer, nightSteps } from '../../src/game/night';
import { seededRng } from '../../src/game/random';
import { chefCount, demonAmong, empathCount } from '../../src/game/readings';
import { teamOf } from '../../src/game/roles';
import { isImpaired, players, seatById } from '../../src/game/seating';
import { baseCounts, expectedCounts } from '../../src/game/setup';
import { ROLE_IDS, type Answer, type Game, type RoleId } from '../../src/game/types';
import { ALL } from './helpers';

/** Every example in the players' guide, replayed with the rules the app itself plays by. */

type Cast = Array<[name: string, role: RoleId, believes?: RoleId]>;
const FILLERS: RoleId[] = ['soldier', 'mayor', 'slayer', 'virgin', 'undertaker'];

/** The people from an example as a real game, with their names as ids. Quiet good players fill up the circle. */
function game(cast: Cast, { size = 8, night = 2 } = {}): Game {
  const spare = FILLERS.filter((role) => !cast.some(([, held]) => held === role));
  const everyone: Cast = [...cast, ...spare.slice(0, Math.max(0, size - cast.length)).map((role): Cast[number] => [`Filler ${role}`, role])];
  const made = createGame(everyone.map(([name, role, believes]) => ({ ...newSeat('player', name), id: name, role, believes: believes ?? null })));
  return { ...made, stage: 'night', cycle: night };
}
const from = (id: RoleId): Cast => EXAMPLES[id].seats.map((s) => (s.believes ? [s.name, s.role, s.believes] : [s.name, s.role]));
const NEITHER = { recluse: false, spy: false };

/** Every card this player could be shown tonight for a given choice. */
function cards(g: Game, who: string, patch: Partial<Answer> = {}): ShowCard[] {
  const step = nightSteps(g).find((s) => s.type === 'role' && s.seats[0] === who);
  if (!step) return [];
  return Array.from({ length: 160 }, (_, seed) => {
    const answer = fillAnswer(g, step, { ...blankAnswer(), truthful: !step.impaired, ...patch }, ALL, seededRng(seed));
    return cardsFor(g, step, answer).filter((c) => c.kind !== 'choose');
  }).flat();
}
const number = (g: Game, who: string, patch?: Partial<Answer>) => [...new Set(cards(g, who, patch).map((c) => (c.kind === 'number' ? c.n : -1)))].sort();
const alive = (g: Game) => players(g).filter((s) => s.alive).length;

describe('examples in the players’ guide', () => {
  it('has one for every character, told to the player who holds it', () => {
    for (const id of ROLE_IDS) {
      const { seats, story, card, to } = EXAMPLES[id];
      expect(seats.filter((s) => s.name === 'You').map((s) => s.role), id).toEqual([id]);
      expect(new Set(seats.map((s) => s.name)).size, id).toBe(seats.length);
      expect(new Set(seats.map((s) => s.role)).size, id).toBe(seats.length);
      expect(story.every((part) => part.length > 40 && part.length < 260), id).toBe(true);
      expect(story.join(' '), id).not.toMatch(/\b(he|she|him|her|his|hers)\b/i);
      const names = seats.map((s) => s.name);
      if (to) expect(names).toContain(to);
      if (card?.kind === 'seats' || card?.kind === 'yesno') {
        expect(card.seats, id).toEqual(seats.filter((s) => s.marked).map((s) => s.name));
      }
    }
  });

  it.each(['washerwoman', 'librarian', 'investigator'] as const)('%s: the pair is one the app could really show', (id) => {
    const { card, seats } = EXAMPLES[id];
    const g = game(from(id), { night: 1 });
    expect(cards(g, 'You')).toContainEqual(card);
    const shown = card as Extract<ShowCard, { kind: 'seats' }>;
    expect(seats.filter((s) => s.marked && s.role === shown.role)).toHaveLength(1);
  });

  it('librarian: shows a 0 when there are no Outsiders', () => {
    const g = game([['You', 'librarian'], ['Dana', 'soldier'], ['Cleo', 'imp']], { night: 1 });
    expect(number(g, 'You')).toEqual([0]);
  });

  it('chef: one pair, and none with Ana in between', () => {
    expect(cards(game(from('chef'), { night: 1 }), 'You')).toContainEqual(EXAMPLES.chef.card);
    expect(chefCount(game([['You', 'chef'], ['Ben', 'poisoner'], ['Ana', 'virgin'], ['Cleo', 'imp'], ['Dana', 'slayer']]), NEITHER)).toBe(0);
  });

  it('empath: 1, then 2 once Ana is dead', () => {
    const g = game(from('empath'));
    expect(new Set(cards(g, 'You').map((c) => JSON.stringify(c)))).toEqual(new Set([JSON.stringify(EXAMPLES.empath.card)]));
    killSeat(g, 'Ana');
    expect(number(g, 'You')).toEqual([2]);
  });

  it('fortune teller: no for Ana and Ben, yes for Ana and Cleo', () => {
    const g = game(from('fortuneteller'));
    expect(cards(g, 'You', { targets: ['Ana', 'Ben'] })[0]).toEqual(EXAMPLES.fortuneteller.card);
    expect(demonAmong(g, ['Ana', 'Cleo'], NEITHER)).toBe(true);
    // The other way to get that yes: Cleo is good, and the red herring.
    const other = game([['You', 'fortuneteller'], ['Ana', 'monk'], ['Ben', 'virgin'], ['Cleo', 'saint'], ['Dana', 'imp']]);
    placeToken(other, 'Cleo', 'herring', 'fortuneteller');
    expect(demonAmong(other, ['Ana', 'Ben'], NEITHER)).toBe(false);
    expect(demonAmong(other, ['Ana', 'Cleo'], NEITHER)).toBe(true);
  });

  it('undertaker: sees who was executed, and is not woken without an execution', () => {
    const g = game(from('undertaker'));
    expect(cards(g, 'You')).toEqual([]);
    g.stage = 'day';
    execute(g, 'Dana', 'vote');
    g.stage = 'night';
    expect(cards(g, 'You')[0]).toEqual(EXAMPLES.undertaker.card);
  });

  it('monk: Ana survives, Ben would not', () => {
    const g = game([...from('monk'), ['Ben', 'chef']]);
    placeToken(g, 'Ana', 'protected', 'monk');
    expect(resolveAttack(g, 'Cleo', 'Ana')).toEqual({ kind: 'none', why: 'protected' });
    expect(resolveAttack(g, 'Cleo', 'Ben')).toEqual({ kind: 'dies' });
  });

  it('ravenkeeper: wakes after being killed at night and learns about Ben', () => {
    const g = game(from('ravenkeeper'));
    expect(cards(g, 'You')).toEqual([]);
    killSeat(g, 'You');
    expect(cards(g, 'You', { targets: ['Ben'] })[0]).toEqual(EXAMPLES.ravenkeeper.card);
  });

  it('virgin: a Townsfolk dies for it, a Minion does not', () => {
    for (const [by, dies] of [['Ana', true], ['Dana', false]] as const) {
      const g = game([...from('virgin'), ['Dana', 'poisoner'], ['Cleo', 'imp']]);
      g.stage = 'day';
      nominationVerdict(g, by, 'You').act?.(g);
      expect(seatById(g, by)!.alive).toBe(!dies);
      expect(g.day.execution?.seat ?? null).toBe(dies ? 'Ana' : null);
      expect(seatById(g, 'You')!.tokens.some((t) => t.kind === 'spent')).toBe(true);
    }
  });

  it('slayer: Cleo dies and good wins, Ana would not have died', () => {
    const g = game([...from('slayer'), ['Ana', 'monk']]);
    g.stage = 'day';
    expect(slayerShot(g, 'You', 'Ana').dies).toBe(false);
    expect(slayerShot(g, 'You', 'Cleo').dies).toBe(true);
    resolveShot(g, 'You', 'Cleo', true);
    expect(checkWin(g)?.team).toBe('good');
    expect(seatById(g, 'You')!.tokens.some((t) => t.kind === 'spent')).toBe(true);
  });

  it('soldier: safe from the Demon, not from the town', () => {
    const g = game(from('soldier'));
    expect(resolveAttack(g, 'Cleo', 'You')).toEqual({ kind: 'none', why: 'soldier' });
    g.stage = 'day';
    execute(g, 'You', 'vote');
    expect(seatById(g, 'You')!.alive).toBe(false);
  });

  it('mayor: three alive and no execution wins, and Ben can die instead', () => {
    const g = game([...from('mayor'), ['Ben', 'monk']], { size: 4 });
    const attack = resolveAttack(g, 'Cleo', 'You');
    expect(attack.kind === 'mayor' && attack.candidates.includes('Ben')).toBe(true);
    killSeat(g, 'Ben');
    g.stage = 'day';
    expect(alive(g)).toBe(3);
    expect(checkWin(g)).toBeNull();
    expect(checkWin(g, { dayOver: true })?.team).toBe('good');
  });

  it('butler: may vote with Ana, not without', () => {
    const g = game(from('butler'));
    placeToken(g, 'Ana', 'master', 'butler');
    expect(butlerNote(g, ['Ana', 'You'])).toBeNull();
    expect(butlerNote(g, ['You'])).not.toBeNull();
  });

  it('drunk: plays an Empath and can be shown a 0 that is not true', () => {
    const g = game(from('drunk'));
    expect(cards(g, 'You')).toContainEqual(EXAMPLES.drunk.card);
    expect(empathCount(g, 'You', NEITHER)).toBe(1);
  });

  it('recluse: Ana can be shown a 1 although both neighbors are good', () => {
    const g = game(from('recluse'));
    expect(cards(g, 'Ana', { registers: { recluse: true, spy: false } })[0]).toEqual(EXAMPLES.recluse.card);
    expect(number(g, 'Ana', { registers: NEITHER })).toEqual([0]);
  });

  it('saint: executed means evil wins, killed at night does not', () => {
    const day = game(from('saint'));
    day.stage = 'day';
    execute(day, 'You', 'vote');
    expect(checkWin(day)?.team).toBe('evil');
    const night = game(from('saint'));
    killSeat(night, 'You');
    expect(checkWin(night)).toBeNull();
  });

  it('poisoner: the Chef can be shown a 0 instead of a 1, and the Monk protects nobody', () => {
    const g = game([['You', 'poisoner'], ['Cleo', 'imp'], ['Dana', 'mayor'], ['Ana', 'chef'], ['Ben', 'monk']], { night: 1 });
    placeToken(g, 'Ana', 'poisoned', 'poisoner');
    expect(chefCount(g, NEITHER)).toBe(1);
    expect(cards(g, 'Ana')).toContainEqual(EXAMPLES.poisoner.card);
    // A token placed by a poisoned Monk has no effect.
    placeToken(g, 'Dana', 'protected', 'monk', { void: true });
    expect(resolveAttack(g, 'Cleo', 'Dana').kind).not.toBe('none');
  });

  it('poison does what the guide says it does', () => {
    const cast: Cast = [['Eli', 'poisoner'], ['Ana', 'empath'], ['Ben', 'monk'], ['Cleo', 'imp'], ['Dana', 'soldier'], ['Gus', 'slayer'], ['Hana', 'chef']];
    const poisoned = (who: string, night = 2) => {
      const g = game(cast, { size: 7, night });
      placeToken(g, who, 'poisoned', 'poisoner');
      return g;
    };
    // Still woken, and shown something that is not true.
    expect(empathCount(poisoned('Ana'), 'Ana', NEITHER)).toBe(1);
    expect(number(poisoned('Ana'), 'Ana')).toEqual([0, 2]);
    // A choice that does nothing.
    const monk = poisoned('Ben');
    const step = nightSteps(monk).find((s) => s.role === 'monk')!;
    monk.night.answers[step.key] = { ...blankAnswer(), targets: ['Hana'] };
    commitStep(monk, step);
    expect(resolveAttack(monk, 'Cleo', 'Hana')).toEqual({ kind: 'dies' });
    expect(slayerShot(poisoned('Gus'), 'Gus', 'Cleo').dies).toBe(false);
    expect(resolveAttack(poisoned('Dana'), 'Cleo', 'Dana')).toEqual({ kind: 'dies' });
    // First to wake, on the first night and on every other one.
    for (const night of [1, 2]) expect(nightSteps(poisoned('Ana', night)).find((s) => s.type === 'role')?.role).toBe('poisoner');
    // Over at dusk, or with the Poisoner.
    const dusk = poisoned('Ana');
    startNight(dusk, ALL, seededRng(1));
    const dead = poisoned('Ana');
    killSeat(dead, 'Eli');
    for (const g of [dusk, dead]) expect(isImpaired(g, seatById(g, 'Ana')!)).toBe(false);
  });

  it('spy: sees the Grimoire, and Dana can be shown a 0', () => {
    const g = game(from('spy'), { night: 1 });
    expect(cards(g, 'You')[0]).toEqual(EXAMPLES.spy.card);
    expect(number(g, 'Dana', { registers: { recluse: false, spy: true } })).toEqual([0]);
  });

  it('scarlet woman: takes over with six alive, not with four', () => {
    for (const [size, takesOver] of [[6, true], [4, false]] as const) {
      const g = game(from('scarletwoman'), { size });
      g.stage = 'day';
      expect(alive(g)).toBe(size);
      execute(g, 'Cleo', 'vote');
      expect(seatById(g, 'You')!.role).toBe(takesOver ? 'imp' : 'scarletwoman');
      expect(checkWin(g)?.team ?? null).toBe(takesOver ? null : 'good');
      g.stage = 'night';
      g.cycle = 3;
      expect(nightSteps(g).some((s) => s.role === 'imp' && s.type === 'role' && s.seats[0] === 'You')).toBe(takesOver);
    }
  });

  it('baron: three Outsiders instead of one with eight players', () => {
    expect(baseCounts(8).outsider).toBe(1);
    expect(expectedCounts(8, ['baron']).outsider).toBe(3);
    expect(EXAMPLES.baron.seats.filter((s) => teamOf(s.role) === 'outsider').map((s) => s.name)).toEqual(['Ana', 'Ben', 'Dana']);
  });

  it('imp: kills Ana, and passes to Dana by choosing itself', () => {
    const g = game(from('imp'));
    expect(resolveAttack(g, 'You', 'Ana')).toEqual({ kind: 'dies' });
    const passed = resolveAttack(g, 'You', 'You');
    expect(passed.kind === 'passes' && passed.heirs).toEqual(['Dana']);
  });
});
