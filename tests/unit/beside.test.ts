import { describe, expect, it } from 'vitest';
import { sizeBeside, type Reach } from '../../src/features/screen/useBeside';

/** A Full HD screen with a video of 200 by 200 in its corner, and 14 pixels around it: how far it is from the middle. */
const CORNER: Reach = { right: 960 - 228, down: 540 - 228 };
/** Whether everything stays clear of the corner at this size. */
const clear = (parts: Reach[], size: number, corner = CORNER) => parts.every(({ right, down }) => right * size <= corner.right + 0.001 || down * size <= corner.down + 0.001);

describe('large words next to a video', () => {
  it('are as large as without one, if they end above it or before it', () => {
    expect(sizeBeside([], CORNER)).toBe(1);
    // A headline as wide as the screen, and something short below it.
    expect(
      sizeBeside(
        [
          { right: 940, down: 200 },
          { right: 300, down: 520 },
        ],
        CORNER,
      ),
    ).toBe(1);
    expect(
      sizeBeside(
        [
          { right: CORNER.right, down: 540 },
          { right: 960, down: CORNER.down },
        ],
        CORNER,
      ),
    ).toBe(1);
    // On the left half there is nothing in the way.
    expect(sizeBeside([{ right: -100, down: 540 }], CORNER)).toBe(1);
  });

  it('get exactly as small as they have to', () => {
    // Shorter is the shorter way here, and flatter is there.
    expect(sizeBeside([{ right: 800, down: 500 }], CORNER)).toBeCloseTo(732 / 800);
    expect(sizeBeside([{ right: 950, down: 330 }], CORNER)).toBeCloseTo(312 / 330);
    // Whatever needs the most room decides for all of them.
    expect(
      sizeBeside(
        [
          { right: 800, down: 500 },
          { right: 750, down: 520 },
          { right: 100, down: 100 },
        ],
        CORNER,
      ),
    ).toBeCloseTo(732 / 800);
  });

  it('never reach into the corner, wherever they are, and could not be larger', () => {
    let seed = 7;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 3000; round++) {
      const parts = Array.from({ length: 1 + Math.floor(chance() * 6) }, () => ({ right: chance() * 960, down: chance() * 540 }));
      const size = sizeBeside(parts, CORNER);
      expect(clear(parts, size)).toBe(true);
      if (size < 1) expect(clear(parts, size * 1.01)).toBe(false);
    }
  });

  it('can still be read on a screen that has hardly any room', () => {
    // A phone held upright: the video begins on the left of the middle, so words can only end above it.
    const phone: Reach = { right: -21, down: 116 };
    expect(sizeBeside([{ right: 150, down: 90 }], phone)).toBe(1);
    expect(sizeBeside([{ right: 150, down: 200 }], phone)).toBeCloseTo(116 / 200);
    expect(sizeBeside([{ right: -10, down: 200 }], phone)).toBeCloseTo(116 / 200);
    // Nothing helps where it is in the way on both sides. Then being read comes first.
    expect(sizeBeside([{ right: 150, down: 90 }], { right: -5, down: -30 })).toBe(0.3);
  });
});
