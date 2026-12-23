/** Places seats around an oval at equal distances along its edge. */

export interface RingPoint {
  x: number;
  y: number;
}

const SAMPLES = 720;

/**
 * Points on a superellipse centred on 0,0. Fraction 0 is the top, and fractions grow clockwise.
 * `squareness` 2 is a plain ellipse. Higher values push seats into the corners of a tall phone screen.
 */
function buildPath(rx: number, ry: number, squareness: number): { points: RingPoint[]; lengths: number[]; total: number } {
  const points: RingPoint[] = [];
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i <= SAMPLES; i++) {
    const angle = (i / SAMPLES) * Math.PI * 2;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const point = {
      x: Math.sign(sin) * Math.abs(sin) ** (2 / squareness) * rx,
      y: -Math.sign(cos) * Math.abs(cos) ** (2 / squareness) * ry,
    };
    const last = points[points.length - 1];
    if (last) total += Math.hypot(point.x - last.x, point.y - last.y);
    points.push(point);
    lengths.push(total);
  }
  return { points, lengths, total };
}

const cache = new Map<string, ReturnType<typeof buildPath>>();

function pathFor(rx: number, ry: number, squareness: number) {
  const key = `${rx.toFixed(1)}|${ry.toFixed(1)}|${squareness}`;
  let path = cache.get(key);
  if (!path) {
    if (cache.size > 40) cache.clear();
    path = buildPath(rx, ry, squareness);
    cache.set(key, path);
  }
  return path;
}

export const wrap = (fraction: number): number => ((fraction % 1) + 1) % 1;

export function ringPoint(fraction: number, rx: number, ry: number, squareness = 2): RingPoint {
  const { points, lengths, total } = pathFor(rx, ry, squareness);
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
  const a = points[low]!;
  const b = points[high]!;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export const ringLength = (rx: number, ry: number, squareness = 2): number => pathFor(rx, ry, squareness).total;

/** The fraction along the ring nearest to a point, for dragging things around it. */
export function nearestFraction(point: RingPoint, rx: number, ry: number, squareness = 2): number {
  const { points, lengths, total } = pathFor(rx, ry, squareness);
  let best = 0;
  let bestDistance = Infinity;
  points.forEach((p, i) => {
    const d = (p.x - point.x) ** 2 + (p.y - point.y) ** 2;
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
