import { ringPoint, type RingPoint } from '../game/ring';

export interface RingLayout {
  /** Token height in pixels. Tokens are ovals, narrower than they are tall. */
  token: number;
  rx: number;
  ry: number;
  points: RingPoint[];
  /** Size of the labels under the tokens, the tallest of them. Smaller when the ring is tight. */
  labelHeight: number;
  labelWidth: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface FitOptions {
  /** Room for a name under each token, for all alike or one by one. Zero when names are written inside the ovals. */
  labelHeight: number | readonly number[];
  labelWidth: number;
  /**
   * For text that gets smaller along with the tokens: the token below which it no longer does, because nobody could read it. The
   * room is what the largest token needs then, and smaller ones take less of it.
   */
  textUntil?: number | undefined;
  max: number;
  min: number;
  squareness: number;
  gap: number;
  aspect: number;
}

/** Whether two of them are on top of each other. All are equally wide, and each is centered on its point. */
function crowded(points: readonly RingPoint[], width: number, heights: readonly number[], gap: number): boolean {
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      if (Math.abs(points[i]!.x - points[j]!.x) < width + gap && Math.abs(points[i]!.y - points[j]!.y) < (heights[i]! + heights[j]!) / 2 + gap) return true;
  return false;
}

/** The largest tokens that fit around the ring without touching each other. */
export function fitRing(width: number, height: number, count: number, place: (index: number) => number, options: FitOptions): RingLayout {
  const { max, min, squareness, gap, aspect, textUntil } = options;
  const labels = typeof options.labelHeight === 'number' ? Array.from({ length: count }, () => options.labelHeight as number) : options.labelHeight;
  const attempt = (token: number): RingLayout & { blockWidth: number; heights: number[] } => {
    const text = textUntil === undefined ? 1 : Math.max(token, textUntil) / max;
    const labelHeight = Math.max(0, ...labels) * text;
    const labelWidth = options.labelWidth * text;
    const blockWidth = Math.max(token * aspect, labelWidth);
    const rx = Math.max(10, (width - blockWidth) / 2 - 2);
    const ry = Math.max(10, (height - token - labelHeight) / 2 - 2);
    const points = Array.from({ length: count }, (_, i) => ringPoint(place(i), rx, ry, squareness));
    return { token, rx, ry, points, labelHeight, labelWidth, blockWidth, heights: labels.map((label) => token + label * text) };
  };
  for (let token = max; token > min; token -= 2) {
    const layout = attempt(token);
    if (!crowded(layout.points, layout.blockWidth, layout.heights, gap)) return layout;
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
function reaches(corner: Size, size: Size, { layout, right, bottom }: ClearRing, { aspect }: FitOptions): boolean {
  const across = Math.max(layout.token * aspect, layout.labelWidth) / 2;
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
