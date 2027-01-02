import { describe, expect, it } from 'vitest';
import { fitCast } from '../../src/ui/fitCast';
import { TEAMS, teamOf } from '../../src/game/roles';
import { LISTS } from './helpers';

/** How many characters of each type there are, for the sets the other tests play with, and for a small one. */
const SETS = [...LISTS.map((list) => TEAMS.map((team) => [...list].filter((id) => teamOf(id) === team).length)), [6, 2, 2, 1]];
const PHONES = [
  { width: 358, height: 623 },
  { width: 358, height: 443 },
  { width: 288, height: 359 },
  { width: 780, height: 193 },
  { width: 756, height: 905 },
  { width: 1116, height: 580 },
];
const WALLS = [
  { width: 1827, height: 676 },
  { width: 1827, height: 470 },
  { width: 973, height: 532 },
  { width: 761, height: 967 },
];
const CASES = SETS.flatMap((counts) => [...PHONES.map((size) => ({ counts, size, large: false })), ...WALLS.map((size) => ({ counts, size, large: true }))]);

const tracks = (template: string): string[] => template.match(/minmax\([^)]*\)|\S+/g)!;
const pixels = (track: string): number => (track.startsWith('minmax') ? 0 : parseFloat(track));

describe('the list of characters to choose from', () => {
  it('puts every character below the heading of its own type, and nowhere else', () => {
    for (const { counts, size, large } of CASES) {
      const { groups } = fitCast(counts, size, large);
      expect(groups.map((g) => g.fields.length)).toEqual(counts);
      const taken = new Set<string>();
      groups.forEach(({ heading, fields }, g) => {
        for (const { row, column } of fields) {
          expect(row).toBeGreaterThan(heading.row);
          expect(column).toBeGreaterThanOrEqual(heading.from);
          expect(column).toBeLessThan(heading.to);
          // No other heading in between, or the character would seem to belong to that one.
          for (const other of groups.filter((_, i) => i !== g)) expect(other.heading.row > heading.row && other.heading.row < row && column >= other.heading.from && column < other.heading.to).toBe(false);
          expect(taken.has(`${row}/${column}`)).toBe(false);
          taken.add(`${row}/${column}`);
        }
      });
    }
  });

  it('keeps the types in order, and the Townsfolk apart from a mix of others', () => {
    for (const { counts, size, large } of CASES) {
      const { groups } = fitCast(counts, size, large);
      const places = groups.map(({ heading }) => heading.row * 1000 + heading.from);
      expect(places).toEqual([...places].sort((a, b) => a - b));
      const beside = groups.filter(({ heading }) => heading.row === groups[0]!.heading.row).length;
      expect([1, counts.length]).toContain(beside);
    }
  });

  it('makes all fields alike, so that none stands out', () => {
    for (const { counts, size, large } of CASES) {
      const { columns, rows, groups } = fitCast(counts, size, large);
      const across = tracks(columns);
      const down = tracks(rows);
      const fields = groups.flatMap((g) => g.fields);
      expect(new Set(fields.map(({ column }) => across[column - 1])).size).toBe(1);
      expect(new Set(fields.map(({ row }) => down[row - 1])).size).toBe(1);
    }
  });

  it('shows Trouble Brewing and Bad Moon Rising all at once on a phone, and everything on a public screen', () => {
    const fits = (counts: number[], size: { width: number; height: number }, large: boolean, least: number) => {
      const down = tracks(fitCast(counts, size, large).rows);
      const free = size.height - down.reduce((sum, track) => sum + pixels(track), 0);
      const count = down.filter((track) => track.startsWith('minmax')).length;
      return count > 0 && free / count >= least;
    };
    for (const counts of SETS.slice(0, 2)) for (const size of PHONES.slice(0, 2)) expect(fits(counts, size, false, 38)).toBe(true);
    for (const counts of SETS) for (const size of WALLS) expect(fits(counts, size, true, 40)).toBe(true);
  });

  it('never makes letters too small to read in somebody’s hands, nor fields too low to hit', () => {
    for (const { counts, size } of CASES.filter((c) => !c.large)) {
      const { letters, rows, groups } = fitCast(counts, size);
      expect(letters).toBeGreaterThanOrEqual(11);
      const field = tracks(rows)[groups[0]!.fields[0]!.row - 1]!;
      if (!field.startsWith('minmax')) expect(pixels(field)).toBeGreaterThanOrEqual(42);
    }
  });

  it('does with a single type, or a single character', () => {
    expect(fitCast([1], PHONES[0]!).groups).toHaveLength(1);
    expect(fitCast([3, 1], PHONES[0]!).groups.map((g) => g.fields.length)).toEqual([3, 1]);
  });
});
