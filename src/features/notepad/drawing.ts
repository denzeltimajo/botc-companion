import { LINE } from './page';

/** What a line can be drawn with. The colors are in the style sheet. */
export const PENS = ['white', 'blue', 'red'] as const;
export type Pen = (typeof PENS)[number];

/** Drawn without lifting the finger. */
export interface Stroke {
  pen: Pen;
  /** Where it goes, as x, y, x, y and so on, from the corner where the text begins. */
  points: readonly number[];
}

export interface Drawing {
  /**
   * How many letters fit on a line of the page that it is drawn on. The page keeps that width from then on, so that the text next
   * to a drawing never breaks in other places, however the phone is held.
   */
  columns: number;
  strokes: readonly Stroke[];
}

/** How far a line may be from where the finger really was. Nobody can see that, and it saves nine points out of ten. */
const TOLERANCE = 0.4;

const isStroke = (value: unknown): value is Stroke => {
  const { pen, points } = (value ?? {}) as Partial<Stroke>;
  return PENS.includes(pen as Pen) && Array.isArray(points) && points.length >= 4 && points.length % 2 === 0 && points.every(Number.isFinite);
};

/** What has been saved, as far as it can still be read. */
export function asDrawing(value: unknown): Drawing | null {
  const { columns, strokes } = (value ?? {}) as Partial<Drawing>;
  if (!Number.isInteger(columns) || columns! < 1 || !Array.isArray(strokes)) return null;
  const readable = strokes.filter(isStroke);
  return readable.length > 0 ? { columns: columns!, strokes: readable } : null;
}

const round = (value: number) => Math.round(value * 10) / 10;

/** How far a line may cut a corner. */
const CORNER = 0.8;

/**
 * A soft line through the points. It turns at each of them as gently as there is room for, but never misses one by more than a
 * hair. So a circle is round, although only some of its points are left, and the corners of a Z stay where they were drawn.
 */
export function pathOf(points: readonly number[]): string {
  const spot = (x: number, y: number) => `${round(x)} ${round(y)}`;
  let end = spot(points[0] ?? 0, points[1] ?? 0);
  let path = `M${end}`;
  for (let i = 0; i + 5 < points.length; i += 2) {
    const [ax, ay, x, y, bx, by] = points.slice(i, i + 6) as [number, number, number, number, number, number];
    const [before, after] = [Math.hypot(x - ax, y - ay) || 1, Math.hypot(bx - x, by - y) || 1];
    const [dx, dy, ex, ey] = [(x - ax) / before, (y - ay) / before, (bx - x) / after, (by - y) / after];
    // The curve begins this far before the point and ends as far behind it. In between, it misses the point by a quarter of that
    // on a full turn to the side, and by nothing if it goes straight on.
    const reach = (4 * CORNER) / Math.hypot(ex - dx, ey - dy);
    const [back, on] = [Math.min(before / 2, reach), Math.min(after / 2, reach)];
    const begin = spot(x - back * dx, y - back * dy);
    if (begin !== end) path += `L${begin}`;
    end = spot(x + on * ex, y + on * ey);
    path += `Q${spot(x, y)} ${end}`;
  }
  return `${path}L${spot(points.at(-2) ?? 0, points.at(-1) ?? 0)}`;
}

/** How far a point is from the line between two others. */
function distance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const [dx, dy] = [bx - ax, by - ay];
  const long = dx * dx + dy * dy;
  const t = long === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / long));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Leaves out every point that the line would go through anyway. */
export function thin(points: readonly number[]): number[] {
  const count = points.length / 2;
  const keep = new Set([0, count - 1]);
  const parts: Array<[number, number]> = [[0, count - 1]];
  while (parts.length > 0) {
    const [from, to] = parts.pop()!;
    let [far, at] = [TOLERANCE, -1];
    for (let i = from + 1; i < to; i++) {
      const away = distance(points[2 * i]!, points[2 * i + 1]!, points[2 * from]!, points[2 * from + 1]!, points[2 * to]!, points[2 * to + 1]!);
      if (away > far) [far, at] = [away, i];
    }
    if (at < 0) continue;
    keep.add(at);
    parts.push([from, at], [at, to]);
  }
  return [...keep].sort((a, b) => a - b).flatMap((i) => [round(points[2 * i]!), round(points[2 * i + 1]!)]);
}

const side = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));

/** Whether an eraser that goes from one place to another comes across a line. */
export function touches({ points }: Stroke, ax: number, ay: number, bx: number, by: number, reach: number): boolean {
  for (let i = 0; i + 3 < points.length; i += 2) {
    const [cx, cy, dx, dy] = points.slice(i, i + 4) as [number, number, number, number];
    const near = Math.min(distance(ax, ay, cx, cy, dx, dy), distance(bx, by, cx, cy, dx, dy), distance(cx, cy, ax, ay, bx, by), distance(dx, dy, ax, ay, bx, by));
    if (near <= reach) return true;
    if (side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0) return true;
  }
  return false;
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const around = (a: Box, b: Box): Box => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) });

/** The room that a line takes up. */
export function boxOf({ points }: Stroke): Box {
  let box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (let i = 0; i < points.length; i += 2) box = around(box, { left: points[i]!, right: points[i]!, top: points[i + 1]!, bottom: points[i + 1]! });
  return box;
}

/** The lower end of a drawing, or 0 without one. */
export const bottomOf = (strokes: readonly Stroke[]): number => strokes.reduce((lowest, stroke) => Math.max(lowest, boxOf(stroke).bottom), 0);

// The text and the drawing ----------------------------------------------------------------------

/** What the text looks like on the page. */
export interface Layout {
  lines: readonly string[];
  /** Where each of them begins, in pixels, and at the end where the next one would. A long line takes up several rows. */
  tops: readonly number[];
}

/** Lines that are this close to each other are one picture. */
const CLOSE = 6;
/** A circle around a word begins a little above the word, and a line under it ends a little below. Both belong to the word. */
const LOOSE = 8;

/** Which lines make up one picture. A table with everybody around it can be dozens of them, and they only make sense together. */
function pictures(strokes: readonly Stroke[]): Array<{ box: Box; strokes: Stroke[] }> {
  const all: Array<{ box: Box; strokes: Stroke[] }> = [];
  for (const stroke of strokes) {
    const picture = { box: boxOf(stroke), strokes: [stroke] };
    const isClose = ({ box: { left, top, right, bottom } }: { box: Box }) =>
      left < picture.box.right + CLOSE && right > picture.box.left - CLOSE && top < picture.box.bottom + CLOSE && bottom > picture.box.top - CLOSE;
    // Together they take up more room, and may be close to yet another one.
    for (let i = all.findIndex(isClose); i >= 0; i = all.findIndex(isClose)) {
      const [other] = all.splice(i, 1);
      picture.box = around(picture.box, other!.box);
      picture.strokes.push(...other!.strokes);
    }
    all.push(picture);
  }
  return all;
}

const isWritten = (line: string) => line.trim() !== '';

/**
 * Where the drawing goes when the text changes. What is drawn around words stays with those words when they move, and a picture
 * below the text makes way when the text reaches it. Next to a picture, or on top of one, anybody can write as they like.
 */
export function makeWay(strokes: readonly Stroke[], before: Layout, after: Layout): readonly Stroke[] {
  const [was, is] = [before.lines, after.lines];
  const most = Math.min(was.length, is.length);
  let same = 0;
  while (same < most && was[same] === is[same]) same++;
  let rest = 0;
  while (rest < most - same && was[was.length - 1 - rest] === is[is.length - 1 - rest]) rest++;

  let from: number;
  let by: number;
  if (was.slice(was.length - rest).some(isWritten)) {
    // There is text below the change, and it has moved as far as this.
    from = before.tops[was.length - rest]!;
    by = after.tops[is.length - rest]! - from;
  } else {
    // The end of the text has moved from one place on the page to another. Before the first word, it is all the way up.
    from = Math.max(after.tops[same] ?? 0, was.some(isWritten) ? before.tops.at(-1)! : 0);
    const to = after.tops.at(-1)!;
    if (to <= from) return strokes;
    const highest = Math.min(...pictures(strokes).map(({ box }) => (isBelow(box, from) ? box.top : Infinity)));
    by = highest < to ? Math.ceil((to - highest) / LINE) * LINE : 0;
  }
  if (by === 0) return strokes;
  const moving = new Set(pictures(strokes).flatMap((picture) => (isBelow(picture.box, from) ? picture.strokes : [])));
  if (moving.size === 0) return strokes;
  return strokes.map((stroke) => (moving.has(stroke) ? { ...stroke, points: stroke.points.map((at, i) => (i % 2 === 1 ? round(at + by) : at)) } : stroke));
}

const isBelow = ({ top, bottom }: Box, y: number) => top >= y - LOOSE && bottom >= y + LOOSE;
