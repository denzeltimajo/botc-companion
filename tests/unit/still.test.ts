import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Somebody explains a tutorial slide while it is up, so it has to hold still: complete after half a second, and from then on
 * nothing comes, goes or changes. Only small things may keep moving, in place.
 */
const css = readFileSync(process.env.SLIDES_CSS ?? 'src/styles/lesson.css', 'utf8');
const BREATHING = ['turn', 'nod', 'hover'];
const LONGEST = 0.5;
/** Faces that turn over one after the other are counted from 0 to 5. */
const LAST_OF_SIX = '5';

const declarations = (property: string): string[] =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(new RegExp(`[\\s;{]${property}:([^;}]+)[;}]`, 'g'))].map((m) => m[1]!.trim());

/** Splits at commas, but not at those within brackets. */
const parts = (value: string): string[] => value.split(/,(?![^(]*\))/).map((part) => part.trim());

const seconds = (text: string): number[] =>
  [...text.replace(/calc\(var\(--i\) \* ([\d.]+)ms\)/g, (_, ms: string) => `${Number(LAST_OF_SIX) * Number(ms)}ms`).matchAll(/(?:^|\s)(-?[\d.]+)(ms|s)\b/g)].map(
    (m) => Number(m[1]) / (m[2] === 'ms' ? 1000 : 1),
  );

describe('tutorial slides hold still', () => {
  it('after half a second at most, delays included', () => {
    const moves = [...declarations('animation'), ...declarations('transition')].flatMap(parts).filter((part) => part !== 'none' && !/\binfinite\b/.test(part));
    expect(moves.length).toBeGreaterThan(20);
    for (const move of moves) {
      const [duration, delay = 0] = seconds(move);
      expect([move, duration !== undefined && Math.round((duration + delay) * 1000) / 1000 <= LONGEST]).toEqual([move, true]);
    }
  });

  it('except for what only breathes', () => {
    const endless = declarations('animation')
      .flatMap(parts)
      .filter((part) => /\binfinite\b/.test(part));
    expect(endless.length).toBeGreaterThan(0);
    for (const move of endless) expect([move, BREATHING.includes(move.split(' ')[0]!)]).toEqual([move, true]);
  });

  it('with no delay or duration set somewhere else', () => {
    for (const property of ['animation-delay', 'animation-duration', 'animation-iteration-count', 'transition-delay', 'transition-duration'])
      expect([property, declarations(property)]).toEqual([property, []]);
  });
});
