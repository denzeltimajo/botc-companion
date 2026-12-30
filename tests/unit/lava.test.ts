import { describe, expect, it } from 'vitest';
import { SIDE, blobsAt, lavaPath, type Blob } from '../../src/ui/lava';

/** A television, a phone, a tablet, a phone held upright, the top of the guide on a wide screen. */
const SHAPES: Array<[number, number]> = [
  [178, 100],
  [100, 178],
  [133, 100],
  [100, 216],
  [380, 100],
];

/** The lines of a picture, each with every point on it and the area it goes around. Around a hole that is less than nothing. */
function lines(path: string): Array<{ points: Array<[number, number]>; area: number }> {
  return path
    .split('M')
    .slice(1)
    .map((line) => {
      const numbers = line.match(/-?[\d.]+/g)!.map(Number);
      const points = Array.from({ length: numbers.length / 2 }, (_, i): [number, number] => [numbers[2 * i]!, numbers[2 * i + 1]!]);
      const area = points.reduce((sum, [x, y], i) => {
        const [u, v] = points[(i + 1) % points.length]!;
        return sum + (x * v - u * y) / 2;
      }, 0);
      return { points, area };
    });
}

type Point = [number, number];

/** How far a place is from the edge of what is liquid. */
function awayFrom(blobs: readonly Blob[], x: number, y: number): number {
  const warm = (px: number, py: number) => blobs.reduce((sum, b) => sum + Math.max(0, 1 - ((px - b.x) ** 2 + (py - b.y) ** 2) / (4 * b.r * b.r)) ** 3, 0);
  const steep = Math.hypot(warm(x + 0.01, y) - warm(x - 0.01, y), warm(x, y + 0.01) - warm(x, y - 0.01)) / 0.02;
  return Math.abs(warm(x, y) - 0.75 ** 3) / steep;
}

const picture = (seconds: number, width: number, height: number) => lines(lavaPath(blobsAt(seconds, width, height), width, height));
const liquid = (all: ReturnType<typeof lines>) => all.reduce((sum, { area }) => sum + area, 0);

describe('the lava lamp', () => {
  it('draws a blob that is alone as a circle of its own size', () => {
    const [circle, ...more] = lines(lavaPath([{ x: 50, y: 40, r: 20 }], 100, 100));
    expect(more).toEqual([]);
    expect(circle!.area / (Math.PI * 400)).toBeCloseTo(1, 1);
    for (const [x, y] of circle!.points) expect(Math.abs(Math.hypot(x - 50, y - 40) - 20)).toBeLessThan(0.05);
  });

  it('lets two blobs flow into each other before they touch, and apart again', () => {
    const pair = (apart: number): Blob[] => [
      { x: 50 - apart / 2, y: 50, r: 10 },
      { x: 50 + apart / 2, y: 50, r: 10 },
    ];
    expect(lines(lavaPath(pair(24), 100, 100))).toHaveLength(1);
    expect(lines(lavaPath(pair(30), 100, 100))).toHaveLength(2);
  });

  it('has a small hole in it only for the blink of an eye, while blobs are flowing into each other', () => {
    const FPS = 8;
    let [seen, longest, now] = [0, 0, 0];
    for (let k = 0; k < 300 * FPS; k++) {
      const dot = picture(k / FPS, 178, 100).some(({ area }) => area < -0.3 && area > -14);
      now = dot ? now + 1 : 0;
      if (dot) seen++;
      longest = Math.max(longest, now);
    }
    expect(seen / (300 * FPS)).toBeLessThan(0.03);
    expect(longest / FPS).toBeLessThan(1);
  });

  it('goes exactly around what is liquid, without corners or flat places', () => {
    const [width, height] = [178, 100];
    let [curves, off] = [0, 0];
    for (let t = 0; t < 600; t += 1.7) {
      const blobs = blobsAt(t, width, height);
      for (const { points } of picture(t, width, height)) {
        for (let k = 0; k + 3 < points.length; k += 3) {
          const [from, one, two, to] = points.slice(k, k + 4) as [Point, Point, Point, Point];
          const [x, y] = [0, 1].map((i) => (from[i]! + 3 * one[i]! + 3 * two[i]! + to[i]!) / 8) as Point;
          // Nobody can see what happens outside.
          if (Math.min(x, y, width - x, height - y) < 2.5) continue;
          curves++;
          if (awayFrom(blobs, x, y) > 0.1) off++;
        }
      }
    }
    expect(curves).toBeGreaterThan(50000);
    // Only where two blobs are just about to meet is it a guess, and that does not take long.
    expect(off / curves).toBeLessThan(0.025);
  });

  it('is the same at the same time, wherever it is', () => {
    expect(blobsAt(71.3, 178, 100)).toEqual(blobsAt(71.3, 178, 100));
    expect(blobsAt(71.3, 178, 100)).not.toEqual(blobsAt(72.3, 178, 100));
  });

  it.each(SHAPES)('is never empty and never full, in %i by %i', (width, height) => {
    for (let t = 0; t < 1200; t += 2.9) {
      const share = liquid(picture(t, width, height)) / (width * height);
      expect(share, `after ${t.toFixed(1)} s`).toBeGreaterThan(0.14);
      expect(share, `after ${t.toFixed(1)} s`).toBeLessThan(0.5);
    }
  });

  it.each(SHAPES)('flows slowly, and never jumps or flickers, in %i by %i', (width, height) => {
    const blink = 1 / 30;
    for (let t = 0; t < 400; t += 1.37) {
      const [now, then] = [blobsAt(t, width, height), blobsAt(t + blink, width, height)];
      // In a second nothing gets further than a fourteenth of the shorter side.
      now.forEach(({ x, y }, i) => expect(Math.hypot(then[i]!.x - x, then[i]!.y - y) / blink, `after ${t.toFixed(1)} s`).toBeLessThan(SIDE / 14));
      // Whatever two pictures differ in is thinner than a hair. A piece that came or went as a whole would be more.
      const change = Math.abs(liquid(lines(lavaPath(now, width, height))) - liquid(lines(lavaPath(then, width, height))));
      expect(change, `after ${t.toFixed(1)} s`).toBeLessThan(0.0009 * width * height);
    }
  });

  it('is only ever made of numbers, and every line closes outside of what can be seen or inside of it', () => {
    for (const [width, height] of [...SHAPES, [100, 100], [900, 100], [100, 1200]] as Array<[number, number]>) {
      for (const t of [0, 45, 132, 3600, 86400 * 30]) {
        const path = lavaPath(blobsAt(t, width, height), width, height);
        expect(path).toMatch(/^(M-?[\d.]+ -?[\d.]+(C-?[\d.]+ -?[\d.]+ -?[\d.]+ -?[\d.]+ -?[\d.]+ -?[\d.]+)+Z)+$/);
        for (const { points } of lines(path))
          for (const [x, y] of points) {
            expect(x).toBeGreaterThanOrEqual(-5);
            expect(x).toBeLessThanOrEqual(width + 5);
            expect(y).toBeGreaterThanOrEqual(-5);
            expect(y).toBeLessThanOrEqual(height + 5);
          }
      }
    }
  });
});
