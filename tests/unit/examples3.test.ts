import { describe, expect, it } from 'vitest';
import type { ShowCard } from '../../src/game/cards';
import { checkWin, execute, questionNote, stumbleNote } from '../../src/game/day';
import { killSeat, resolveAttack, strike } from '../../src/game/effects';
import { EXAMPLES, SMALL_EXAMPLES, exampleFor, type Example } from '../../src/game/examples';
import { createGame, newSeat, startNight } from '../../src/game/game';
import { blankAnswer, cardsFor, fillAnswer, nightSteps, type Step } from '../../src/game/night';
import { OFFICIAL } from '../../src/game/presets';
import { seededRng } from '../../src/game/random';
import { empathCount, nearestMinion } from '../../src/game/readings';
import { teamOf } from '../../src/game/roles';
import { players, seatById, stepsBetween } from '../../src/game/seating';
import { baseCounts, expectedCounts } from '../../src/game/setup';
import type { Answer, Game, RoleId } from '../../src/game/types';

/** The examples that players of No Greater Joy read, replayed with the characters of that script and nobody else. */

const JOY = OFFICIAL.find((p) => p.id === 'ngj')!.roles;
const LIST: ReadonlySet<RoleId> = new Set(JOY);
const NEITHER = { recluse: false, spy: false };
type Cast = Array<[name: string, role: RoleId, believes?: RoleId]>;

/** The people from an example, and whoever else is needed for a table of this size. Names are ids. */
function game(example: Example, { size = 5, night = 2, others = [] as Cast } = {}): Game {
  const cast: Cast = [...example.seats.map((s): Cast[number] => (s.believes ? [s.name, s.role, s.believes] : [s.name, s.role])), ...others];
  const spare = (['imp', 'empath', 'investigator', 'klutz', 'clockmaker', 'artist', 'sage'] as RoleId[]).filter((role) => !cast.some(([, held, believes]) => held === role || believes === role));
  const everyone: Cast = [...cast, ...spare.slice(0, Math.max(0, size - cast.length)).map((role): Cast[number] => [`The ${role}`, role])];
  const made = createGame(everyone.map(([name, role, believes]) => ({ ...newSeat('player', name), id: name, role, believes: believes ?? null, told: believes ?? role })));
  Object.assign(made, { cycle: night - 1, stage: night === 1 ? 'setup' : 'day' });
  startNight(made, LIST, seededRng(1));
  return made;
}
const turn = (g: Game, who = 'You'): Step | undefined => nightSteps(g).find((s) => s.type === 'role' && s.seats[0] === who);
const cards = (g: Game, patch: Partial<Answer> = {}): ShowCard[] => {
  const step = turn(g)!;
  return Array.from({ length: 160 }, (_, seed) => cardsFor(g, step, fillAnswer(g, step, { ...blankAnswer(), truthful: !step.impaired, ...patch }, LIST, seededRng(seed))).filter((c) => c.kind !== 'choose')).flat();
};
const used = (role: RoleId): Example => exampleFor(role, JOY);

describe('examples for No Greater Joy', () => {
  it('are told like all the others', () => {
    for (const [id, example] of Object.entries(SMALL_EXAMPLES) as Array<[RoleId, Example]>) {
      const { seats, story, card } = example;
      expect(used(id)).toBe(example);
      expect(seats.filter((s) => s.name === 'You').map((s) => s.role), id).toEqual([id]);
      expect(new Set(seats.map((s) => s.role)).size, id).toBe(seats.length);
      expect(story.every((part) => part.length > 40 && part.length < 260), id).toBe(true);
      expect(story.join(' '), id).not.toMatch(/\b(he|she|him|her|his|hers)\b/i);
      if (card?.kind === 'seats') expect(card.seats, id).toEqual(seats.filter((s) => s.marked).map((s) => s.name));
    }
  });

  it('clockmaker: a 2, and two places for the Demon once Ana is known', () => {
    for (const size of [5, 6]) {
      const g = game(used('clockmaker'), { night: 1, size });
      expect(new Set(cards(g).map((c) => JSON.stringify(c)))).toEqual(new Set([JSON.stringify(EXAMPLES.clockmaker.card)]));
      expect(nearestMinion(g, NEITHER)).toMatchObject({ demon: { id: 'Cleo' }, minion: { id: 'Ana' }, steps: 2 });
      expect(players(g).filter((s) => stepsBetween(g, 'Ana', s.id) === 2)).toHaveLength(2);
    }
  });

  it('artist: a true yes, once, and Cleo is all that is left', () => {
    const g = game(used('artist'), { others: [['Dana', 'baron'], ['Eli', 'chambermaid']] });
    expect(resolveAttack(g, 'Cleo', 'Ben')).toEqual({ kind: 'dies' });
    g.stage = 'day';
    expect(questionNote(g, 'You')).toMatchObject({ counts: true });
    expect(['Ben', 'Cleo'].some((id) => seatById(g, id)!.role === 'imp')).toBe(true);
    execute(g, 'Cleo', 'vote');
    expect(checkWin(g)?.team).toBe('good');
  });

  it('sage: Ana and Cleo, if it was the Demon', () => {
    const g = game(used('sage'), { others: [['Dana', 'baron'], ['Eli', 'artist']] });
    expect(turn(g)).toBeUndefined();
    strike(g, 'You', 'demon');
    expect(cards(g)).toContainEqual(EXAMPLES.sage.card);
    expect(cards(g).every((c) => c.kind === 'seats' && c.seats.includes('Cleo'))).toBe(true);
  });

  it('klutz: nothing with Ana, and the end with Dana', () => {
    const g = game(used('klutz'), { others: [['Cleo', 'imp'], ['Eli', 'artist'], ['Farah', 'sage']] });
    g.stage = 'day';
    execute(g, 'You', 'vote');
    expect(checkWin(g)).toBeNull();
    expect([stumbleNote(g, 'You', 'Ana').loses, stumbleNote(g, 'You', 'Dana').loses]).toEqual([false, true]);
  });

  it('investigator: Eli or Farah is the Baron, and there are more Outsiders than usual', () => {
    const g = game(used('investigator'), { night: 1 });
    expect(cards(g)).toContainEqual(SMALL_EXAMPLES.investigator!.card);
    for (const size of [5, 6]) expect(expectedCounts(size, ['baron'], LIST).outsider).toBeGreaterThan(baseCounts(size).outsider);
  });

  it('empath: 1, then 2 once Ana is dead', () => {
    const g = game(used('empath'));
    expect(new Set(cards(g).map((c) => JSON.stringify(c)))).toEqual(new Set([JSON.stringify(SMALL_EXAMPLES.empath!.card)]));
    killSeat(g, 'Ana');
    expect(empathCount(g, 'You', NEITHER)).toBe(2);
  });

  it('chambermaid: a 1 about Ana and Ben, and a 2 with an Investigator', () => {
    const g = game(used('chambermaid'), { night: 1, others: [['Cleo', 'imp'], ['Dana', 'baron']] });
    expect(cards(g, { targets: ['Ana', 'Ben'] })[0]).toEqual(SMALL_EXAMPLES.chambermaid!.card);
    const other = structuredClone(g);
    seatById(other, 'Ben')!.role = 'investigator';
    expect(cards(other, { targets: ['Ana', 'Ben'] })[0]).toMatchObject({ n: 2 });
  });

  it('drunk: plays an Empath and can be shown a 0 that is not true', () => {
    const g = game(used('drunk'));
    expect(cards(g)).toContainEqual(SMALL_EXAMPLES.drunk!.card);
    expect(empathCount(g, 'You', NEITHER)).toBe(1);
  });

  it('baron: two Outsiders instead of none with five players', () => {
    expect([baseCounts(5).outsider, expectedCounts(5, ['baron'], LIST).outsider]).toEqual([0, 2]);
    expect(used('baron').seats.filter((s) => teamOf(s.role) === 'outsider').map((s) => s.name)).toEqual(['Ana', 'Ben']);
  });

  it('imp: kills Ana, and passes to Dana by choosing itself', () => {
    const g = game(used('imp'));
    expect(resolveAttack(g, 'You', 'Ana')).toEqual({ kind: 'dies' });
    const passed = resolveAttack(g, 'You', 'You');
    expect(passed.kind === 'passes' && passed.heirs).toEqual(['Dana']);
  });
});
