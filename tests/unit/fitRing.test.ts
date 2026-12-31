import { describe, expect, it } from 'vitest';
import { fitClear, fitRing, type ClearRing, type FitOptions, type Size } from '../../src/ui/fitRing';

/** The ring of names as the public screen draws it: by day with names inside wide ovals, and with labels below when characters show. */
const kinds = (size: Size): FitOptions[] => {
  const short = Math.min(size.width, size.height);
  const unit = Math.min(Math.max(size.width, size.height) / 178, short / 100);
  return [
    { labelHeight: 0, labelWidth: 0, max: Math.min(230, short * 0.235), min: 40, squareness: 2.7, gap: 8, aspect: size.width > size.height * 1.2 ? 1.36 : 0.96 },
    { labelHeight: 7.3 * unit, labelWidth: 19 * unit, max: Math.min(170, short * 0.18), min: 40, squareness: 2.7, gap: 8, aspect: 0.78 },
    { labelHeight: 0, labelWidth: 0, max: 150, min: 60, squareness: 2.3, gap: 4, aspect: size.width > size.height * 1.2 ? 1.36 : 0.96 },
  ];
};
/** What the ring gets on a 4K television, on Full HD, on a laptop, on an upright one, on a tablet and on a phone, and how much of it a video takes. */
const SCREENS: Array<[string, Size, Size]> = [
  ['4K', { width: 1851, height: 977 }, { width: 78, height: 38 }],
  ['Full HD', { width: 1851, height: 977 }, { width: 178, height: 138 }],
  ['Full HD, card', { width: 1823, height: 700 }, { width: 164, height: 164 }],
  ['laptop', { width: 1234, height: 640 }, { width: 186, height: 154 }],
  ['upright', { width: 1013, height: 1800 }, { width: 176, height: 130 }],
  ['tablet', { width: 770, height: 1190 }, { width: 192, height: 150 }],
  ['phone', { width: 370, height: 780 }, { width: 198, height: 170 }],
];

/** The empty space between a token and the corner. Below zero, somebody sits under it. */
function room({ layout, right, bottom }: ClearRing, size: Size, corner: Size, options: FitOptions): number {
  return Math.min(
    ...layout.points.map((point) => {
      const x = (size.width - right) / 2 + point.x;
      const y = (size.height - bottom) / 2 + point.y;
      const dx = Math.max(0, size.width - corner.width - x);
      const dy = Math.max(0, size.height - corner.height - y);
      const a = Math.max(layout.token * options.aspect, options.labelWidth) / 2;
      const b = (layout.token + layout.labelHeight) / 2;
      if (layout.labelHeight > 0) return Math.max(dx - a, dy - b);
      return dx === 0 && dy === 0 ? -1 : Math.hypot(dx, dy) * (1 - 1 / Math.hypot(dx / a, dy / b));
    }),
  );
}
const cases = SCREENS.flatMap(([name, size, corner]) => kinds(size).map((options, kind) => ({ name, size, corner, options, kind })));

describe('A ring of names with a video in the corner', () => {
  it('never puts anybody under it, and never two people on top of each other', () => {
    let moved = 0;
    let same = 0;
    for (const { name, size, corner, options, kind } of cases)
      for (let count = 5; count <= 20; count++)
        for (let turn = (count * 0.17) % 0.31; turn < 1; turn += 0.31) {
          const place = (i: number) => i / count + turn;
          const ring = fitClear(size, corner, count, place, options);
          const what = [name, kind, count, turn.toFixed(2)];
          if (room(ring, size, corner, options) <= 0) expect(what).toEqual('clear of the corner');
          const whole = fitRing(size.width, size.height, count, place, options);
          if (ring.right + ring.bottom > 0) {
            moved++;
            // At least as large as with a whole strip left free.
            const apart = Math.max(options.gap, whole.token * 0.07);
            const strips = [fitRing(size.width - corner.width - apart, size.height, count, place, options), fitRing(size.width, size.height - corner.height - apart, count, place, options)];
            expect(ring.layout.token).toBeGreaterThanOrEqual(Math.max(...strips.map((strip) => strip.token)) - 0.001);
          } else {
            same++;
            expect([ring.layout.token, ring.layout.rx, ring.layout.ry]).toEqual([whole.token, whole.rx, whole.ry]);
          }
        }
    expect([moved > 250, same > 250]).toEqual([true, true]);
  });

  it('changes nothing on a 4K television with a usual table', () => {
    const [, size, corner] = SCREENS[0]!;
    for (const options of kinds(size))
      for (let count = 5; count <= 15; count++) expect(fitClear(size, corner, count, (i) => i / count, options)).toMatchObject({ right: 0, bottom: 0 });
  });

  it('is an ordinary ring without anything in the corner', () => {
    const [, size] = SCREENS[1]!;
    const options = kinds(size)[0]!;
    for (const nothing of [null, { width: -20, height: 100 }, { width: 100, height: 0 }])
      expect(fitClear(size, nothing, 9, (i) => i / 9, options)).toEqual({ layout: fitRing(size.width, size.height, 9, (i) => i / 9, options), right: 0, bottom: 0 });
  });
});

describe('A ring with more to say about some than about others', () => {
  /** What the Spy sees on phones, tablets and upright screens. */
  const AREAS: Size[] = [{ width: 320, height: 480 }, { width: 374, height: 640 }, { width: 780, height: 1000 }];
  const options = { labelWidth: 68, max: 70, min: 26, squareness: 2.6, gap: 4, aspect: 0.78 };
  const heights = (count: number) => Array.from({ length: count }, (_, i) => [25, 25, 48, 25, 71][(i * 3 + count) % 5]!);

  it('gives everybody the room for their own text, and not for the longest', () => {
    let larger = 0;
    for (const { width, height } of AREAS)
      for (let count = 5; count <= 15; count++) {
        const own = heights(count);
        const place = (i: number) => i / count;
        const ring = fitRing(width, height, count, place, { ...options, labelHeight: own });
        const alike = fitRing(width, height, count, place, { ...options, labelHeight: Math.max(...own) });
        expect(ring.token).toBeGreaterThanOrEqual(alike.token);
        if (ring.token > alike.token) larger++;
        const boxes = ring.points.map(({ x, y }, i) => ({ x, y, half: (ring.token + own[i]!) / 2 }));
        for (const box of boxes) expect(Math.abs(box.y) + box.half).toBeLessThanOrEqual(height / 2);
        if (ring.token > options.min)
          boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) >= options.labelWidth || Math.abs(a.y - b.y) >= a.half + b.half).toBe(true)));
      }
    expect(larger).toBeGreaterThan(5);
  });

  it('makes the text smaller along with the ovals for as long as somebody can read it', () => {
    const large = { ...options, max: 168, labelHeight: 120, labelWidth: 218, textUntil: 65, gap: 10 };
    const sizes = [1, 0.6, 0.4, 0.25].map((scale) => fitRing(1900 * scale, 1000 * scale, 15, (i) => i / 15, large));
    for (const { token, labelHeight, labelWidth } of sizes) {
      const letters = Math.max(token, large.textUntil) / large.max;
      expect([labelHeight, labelWidth]).toEqual([large.labelHeight * letters, large.labelWidth * letters]);
    }
    expect(sizes[0]!.token).toBeGreaterThan(large.textUntil);
    expect(sizes[3]!.token).toBeLessThan(large.textUntil);
  });
});
