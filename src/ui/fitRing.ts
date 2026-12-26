import { ringPoint, type RingPoint } from '../game/ring';

export interface RingLayout {
  /** Token height in pixels. Tokens are ovals, narrower than they are tall. */
  token: number;
  rx: number;
  ry: number;
  points: RingPoint[];
  /** Height of the label under each token. Shorter when the ring is tight. */
  labelHeight: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface FitOptions {
  /** Room for a name under each token. Zero when names are written inside the ovals. */
  labelHeight: number;
  labelWidth: number;
  max: number;
  min: number;
  squareness: number;
  gap: number;
  aspect: number;
}

/** Whether two of them are on top of each other. */
function crowded(points: readonly RingPoint[], across: number, down: number): boolean {
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++) if (Math.abs(points[i]!.x - points[j]!.x) < across && Math.abs(points[i]!.y - points[j]!.y) < down) return true;
  return false;
}

/** The largest tokens that fit around the ring without touching each other. */
export function fitRing(width: number, height: number, count: number, place: (index: number) => number, options: FitOptions): RingLayout {
  const { labelHeight, labelWidth, max, min, squareness, gap, aspect } = options;
  const attempt = (token: number): RingLayout & { blockWidth: number; blockHeight: number } => {
    const blockWidth = Math.max(token * aspect, labelWidth);
    const blockHeight = token + labelHeight;
    const rx = Math.max(10, (width - blockWidth) / 2 - 2);
    const ry = Math.max(10, (height - blockHeight) / 2 - 2);
    const points = Array.from({ length: count }, (_, i) => ringPoint(place(i), rx, ry, squareness));
    return { token, rx, ry, points, labelHeight, blockWidth, blockHeight };
  };
  for (let token = max; token > min; token -= 2) {
    const layout = attempt(token);
    if (!crowded(layout.points, layout.blockWidth + gap, layout.blockHeight + gap)) return layout;
  }
  return attempt(min);
}

/** A ring that leaves some of its space unused: a strip on the right, or one at the bottom. */
export interface ClearRing {
  layout: RingLayout;
  right: number;
  bottom: number;
}

/** Whether somebody sits under what stands in the corner. An oval may come closer than the box around it. */
function reaches(corner: Size, size: Size, { layout, right, bottom }: ClearRing, { labelWidth, aspect }: FitOptions): boolean {
  const across = Math.max(layout.token * aspect, labelWidth) / 2;
  const down = (layout.token + layout.labelHeight) / 2;
  return layout.points.some((point) => {
    // From the middle of the token to the nearest spot that is taken.
    const x = Math.max(0, size.width - corner.width - ((size.width - right) / 2 + point.x));
    const y = Math.max(0, size.height - corner.height - ((size.height - bottom) / 2 + point.y));
    return layout.labelHeight === 0 ? Math.hypot(x / across, y / down) < 1 : x < across && y < down;
  });
}

const STEPS = [0.25, 0.5, 0.75, 1];

/**
 * The same around something that stands in the bottom right corner. Mostly nobody sits there, and nothing changes. Otherwise
 * the ring gives up as little as it can, on the side where names stay largest. `corner` is how far it reaches into the ring.
 */
export function fitClear(size: Size, corner: Size | null, count: number, place: (index: number) => number, options: FitOptions): ClearRing {
  const fit = (right: number, bottom: number): ClearRing => ({
    layout: fitRing(size.width - right, size.height - bottom, count, place, options),
    right,
    bottom,
  });
  const whole = fit(0, 0);
  if (!corner || corner.width <= 0 || corner.height <= 0) return whole;
  // Some air around it, and whoever is meant right now has a thick line around them.
  const apart = Math.max(options.gap, whole.layout.token * 0.07);
  const taken = { width: corner.width + apart, height: corner.height + apart };
  if (!reaches(taken, size, whole, options)) return whole;

  const area = ({ right, bottom }: ClearRing) => (size.width - right) * (size.height - bottom);
  const best = (rings: ClearRing[]): ClearRing =>
    rings
      .filter((ring) => !reaches(taken, size, ring, options))
      .reduce((a, b) => (b.layout.token > a.layout.token || (b.layout.token === a.layout.token && area(b) > area(a)) ? b : a));
  // Giving up a whole strip is always enough, so there is always something left.
  const found = best(STEPS.flatMap((step) => [fit(taken.width * step, 0), fit(0, taken.height * step)]));
  // Maybe a little less will do.
  return best([found, fit(Math.max(0, found.right - taken.width / 8), Math.max(0, found.bottom - taken.height / 8))]);
}
