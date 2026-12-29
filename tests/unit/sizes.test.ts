import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SIZES } from '../../src/features/guide/useGuideSize';

const css = readFileSync(new URL('../../src/styles/guide.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** How many pixels one of the guide's own units is. */
const unit = (size: string, name: string) => {
  const own = size === 'm' ? undefined : css.match(new RegExp(`\\.guide\\[data-size='${size}'\\] \\{[^}]*?${name}: ([^;]+);`))?.[1];
  return own ?? css.match(new RegExp(`\\.guide \\{[^}]*?${name}: ([^;]+);`))![1]!;
};

describe('the sizes of the guide', () => {
  it('has five, in order', () => {
    expect(SIZES.map(({ label }) => label)).toEqual(['XS', 'S', 'M', 'L', 'XL']);
    const pixels = SIZES.map(({ value }) => Number(unit(value, '--p').match(/[\d.]+(?=px)/)![0]));
    expect(pixels).toEqual([...pixels].sort((a, b) => a - b));
    expect(new Set(pixels).size).toBe(5);
    expect(pixels[2]).toBe(1);
  });

  it('keeps the switch where it is while somebody tries them, except for the wall', () => {
    for (const size of ['xs', 's', 'm', 'l']) expect(unit(size, '--h')).toBe('1px');
  });

  it('applies to every letter and every icon', () => {
    const fixed = [...css.matchAll(/font(?:-size)?: ([^;]+);/g)].map((m) => m[1]!).filter((value) => !/var\(--[phb]\)|^(inherit|[\d.]+em)$/.test(value));
    expect(fixed).toEqual([]);
  });
});
