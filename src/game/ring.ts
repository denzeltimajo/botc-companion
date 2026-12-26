/** Places seats around an oval at equal distances along its edge. */

export interface RingPoint {
  x: number;
  y: number;
}

const SAMPLES = 720;

/**
 * Points on a superellipse around 0,0 that is one unit wide and high each way. Fraction 0 is the top, and fractions grow
 * clockwise. `squareness` 2 is a circle. Higher values push seats into the corners of a tall phone screen.
 */
const shapes = new Map<number, RingPoint[]>();

function shapeOf(squareness: number): RingPoint[] {
  let shape = shapes.get(squareness);
  if (!shape) {
    shape = Array.from({ length: SAMPLES + 1 }, (_, i) => {
      const angle = (i / SAMPLES) * Math.PI * 2;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      return { x: Math.sign(sin) * Math.abs(sin) ** (2 / squareness), y: -Math.sign(cos) * Math.abs(cos) ** (2 / squareness) };
    });
    shapes.set(squareness, shape);
  }
  return shape;
}

/** How far it is along the edge to each of those points once the shape is `rx` wide and `ry` high. A ring is tried in many sizes before it fits, so this has to be quick. */
function measure(shape: readonly RingPoint[], rx: number, ry: number): Float64Array {
  const lengths = new Float64Array(shape.length);
  for (let i = 1; i < shape.length; i++) {
    const x = (shape[i]!.x - shape[i - 1]!.x) * rx;
    const y = (shape[i]!.y - shape[i - 1]!.y) * ry;
    lengths[i] = lengths[i - 1]! + Math.sqrt(x * x + y * y);
  }
  return lengths;
}

const cache = new Map<string, { shape: RingPoint[]; lengths: Float64Array; total: number }>();

function pathFor(rx: number, ry: number, squareness: number) {
  const key = `${rx.toFixed(1)}|${ry.toFixed(1)}|${squareness}`;
  let path = cache.get(key);
  if (!path) {
    if (cache.size > 40) cache.clear();
    const shape = shapeOf(squareness);
    const lengths = measure(shape, rx, ry);
    path = { shape, lengths, total: lengths[SAMPLES]! };
    cache.set(key, path);
  }
  return path;
}

export const wrap = (fraction: number): number => ((fraction % 1) + 1) % 1;

export function ringPoint(fraction: number, rx: number, ry: number, squareness = 2): RingPoint {
  const { shape, lengths, total } = pathFor(rx, ry, squareness);
  const target = wrap(fraction) * total;
  let low = 0;
  let high = lengths.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (lengths[mid]! <= target) low = mid;
    else high = mid;
  }
  const span = lengths[high]! - lengths[low]!;
  const t = span === 0 ? 0 : (target - lengths[low]!) / span;
  const a = shape[low]!;
  const b = shape[high]!;
  return { x: (a.x + (b.x - a.x) * t) * rx, y: (a.y + (b.y - a.y) * t) * ry };
}

/** The fraction along the ring nearest to a point, for dragging things around it. */
export function nearestFraction(point: RingPoint, rx: number, ry: number, squareness = 2): number {
  const { shape, lengths, total } = pathFor(rx, ry, squareness);
  let best = 0;
  let bestDistance = Infinity;
  shape.forEach((p, i) => {
    const d = (p.x * rx - point.x) ** 2 + (p.y * ry - point.y) ** 2;
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  });
  return wrap(lengths[best]! / total);
}

/**
 * Where seat `index` belongs on the public screen.
 * `screenAt` is where the real screen stands around the table, as a fraction of the seat ring. That spot is drawn at the
 * top, so someone facing the screen sees the people on their left on the left.
 */
export function screenFraction(index: number, seatCount: number, screenAt: number, flip: boolean): number {
  const fraction = index / Math.max(1, seatCount) - screenAt;
  return wrap(flip ? -fraction : fraction);
}
