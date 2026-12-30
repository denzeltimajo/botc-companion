/**
 * A lava lamp, as one line around everything that is liquid in it. Every blob is a warm place. Where the warmth of several adds
 * up, they flow into each other, long before they touch. All of it only depends on the time, so there is nothing to keep.
 */

export interface Blob {
  x: number;
  y: number;
  /** How far the line is away from the middle while nothing else is near. */
  r: number;
}

/** The shorter side of a lamp is this long, whatever its size on the screen. */
export const SIDE = 100;

/** Numbers that look random and are always the same, from 0 to 1. */
const chance = (n: number, k: number): number => {
  const x = Math.sin(n * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const TURN = Math.PI * 2;

/** Up and down at an even pace, only softer at either end. From -1 to 1. */
const updown = (way: number): number => Math.asin(0.97 * Math.sin(way)) / Math.asin(0.97);

/** Everything that floats, and what lies at the bottom and hangs at the top, after so many seconds. */
export function blobsAt(seconds: number, width: number, height: number): Blob[] {
  const blobs: Blob[] = [];
  const many = Math.min(26, Math.max(4, Math.round((width * height) / 1650)));
  for (let i = 0; i < many; i++) {
    // The first ones are the largest. Wherever one stops counting, these places are spread evenly.
    const column = width * ((i * 0.618034 + 0.3 + 0.06 * chance(i, 3)) % 1);
    const r = 4.8 + 9 * (1 - i / (many - 1)) ** 1.5;
    const turn = (62 + 40 * chance(i, 1)) * Math.sqrt(height / SIDE);
    const way = TURN * (seconds / turn + chance(i, 2));
    const x = column + 6 * Math.sin(way * 0.62 + TURN * chance(i, 4));
    const y = height / 2 - (height / 2 + r * 0.5) * updown(way);
    // A head, and what it drags along. So it is an egg while it moves, and round where it turns. Never longer than that.
    const behind = r * Math.cos(way);
    [1, 0.78, 0.56].forEach((part, k) => {
      const wobble = 0.14 * r * k;
      blobs.push({
        x: x + wobble * Math.sin(way * 5 + 2 * k + i),
        y: y + 0.42 * k * behind + wobble * Math.cos(way * 4 + i),
        r: r * part * (1 + 0.06 * Math.sin(way * 3 + i + k)),
      });
    });
  }
  for (const [side, depth] of [
    [height, 0.62],
    [0, 0.8],
  ] as const) {
    const wide = Math.max(3, Math.round(width / 30));
    for (let i = 0; i <= wide; i++) {
      const k = i + (side ? 40 : 80);
      const r = 17 + 7 * chance(k, 1);
      const sway = TURN * (seconds / (38 + 20 * chance(k, 2)) + chance(k, 3));
      blobs.push({ x: (width * i) / wide + 6 * Math.sin(sway), y: side + (side ? 1 : -1) * r * (depth + 0.12 * Math.cos(sway * 0.8)), r });
    }
  }
  return blobs;
}

/** How much warmth it takes to be liquid. With this much, a blob on its own is exactly as large as its `r`. */
const LIQUID = (1 - 0.25) ** 3;

/** From 1 in the middle to 0 at twice the radius. */
const warmth = ({ x, y, r }: Blob, px: number, py: number): number => {
  const near = 1 - ((px - x) ** 2 + (py - y) ** 2) / (4 * r * r);
  return near > 0 ? near * near * near : 0;
};

/** Where the line crosses the grid. `way` is one long, and points along the line. */
interface Crossing {
  x: number;
  y: number;
  way: [number, number] | null;
}

/** The line around everything liquid, as the path of an SVG. `step` is how closely it is looked at. */
export function lavaPath(blobs: readonly Blob[], width: number, height: number, step = 2.5): string {
  // One more step on every side, where nothing is liquid, so that every line closes outside of the picture.
  const cols = Math.ceil(width / step) + 3;
  const rows = Math.ceil(height / step) + 3;
  const at = (i: number) => (i - 1) * step;
  const field = new Float32Array(cols * rows);
  for (const blob of blobs) {
    const reach = 2 * blob.r;
    const right = Math.min(cols - 2, Math.floor((blob.x + reach) / step) + 1);
    const low = Math.min(rows - 2, Math.floor((blob.y + reach) / step) + 1);
    for (let j = Math.max(1, Math.ceil((blob.y - reach) / step) + 1); j <= low; j++)
      for (let i = Math.max(1, Math.ceil((blob.x - reach) / step) + 1); i <= right; i++) field[j * cols + i]! += warmth(blob, at(i), at(j));
  }

  // Where the line crosses the grid: first between a point and its neighbor to the right, then between it and the one below.
  const down = cols * rows;
  const next = new Int32Array(2 * down).fill(-1);
  const link = (from: number, to: number) => void (next[from] = to);
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const p = j * cols + i;
      const [a, b, c, d] = [field[p]!, field[p + 1]!, field[p + cols + 1]!, field[p + cols]!];
      const kind = (a > LIQUID ? 8 : 0) | (b > LIQUID ? 4 : 0) | (c > LIQUID ? 2 : 0) | (d > LIQUID ? 1 : 0);
      if (kind === 0 || kind === 15) continue;
      const [top, right, bottom, left] = [p, down + p + 1, p + cols, down + p];
      const joined = a + b + c + d > 4 * LIQUID;
      // Liquid is always on the same side of the line, so every piece ends where another one begins.
      if (kind === 1) link(left, bottom);
      else if (kind === 2) link(bottom, right);
      else if (kind === 3) link(left, right);
      else if (kind === 4) link(right, top);
      else if (kind === 5) (link(left, joined ? top : bottom), link(right, joined ? bottom : top));
      else if (kind === 6) link(bottom, top);
      else if (kind === 7) link(left, top);
      else if (kind === 8) link(top, left);
      else if (kind === 9) link(top, bottom);
      else if (kind === 10) (link(top, joined ? right : left), link(bottom, joined ? left : right));
      else if (kind === 11) link(top, right);
      else if (kind === 12) link(right, left);
      else if (kind === 13) link(right, bottom);
      else link(bottom, left);
    }

  const inside = (i: number, j: number): boolean => i > 0 && j > 0 && i < cols - 1 && j < rows - 1;
  /**
   * The exact place of a crossing, and which way the line goes there, as far as that is known. A straight line between two points
   * of the grid would only be nearly right, and the outline would tremble.
   */
  const place = (edge: number): Crossing => {
    const across = edge < down;
    const p = across ? edge : edge - down;
    const [i, j] = [p % cols, Math.floor(p / cols)];
    const [x, y] = [at(i), at(j)];
    const [from, to] = [field[p]!, field[across ? p + 1 : p + cols]!];
    let t = (LIQUID - from) / (to - from);
    let way: Crossing['way'] = null;
    if (inside(i, j) && inside(across ? i + 1 : i, across ? j : j + 1)) {
      const [px, py] = [x + (across ? t * step : 0), y + (across ? 0 : t * step)];
      let [here, warmerX, warmerY] = [0, 0, 0];
      for (const blob of blobs) {
        const near = 1 - ((px - blob.x) ** 2 + (py - blob.y) ** 2) / (4 * blob.r * blob.r);
        if (near <= 0) continue;
        here += near * near * near;
        const steep = (near * near) / (blob.r * blob.r);
        warmerX += steep * (blob.x - px);
        warmerY += steep * (blob.y - py);
      }
      const [f, g] = here > LIQUID === from > LIQUID ? [t, 1] : [0, t];
      const [low, high] = f === t ? [here, to] : [from, here];
      if (high !== low) t = f + ((LIQUID - low) / (high - low)) * (g - f);
      // At a right angle to where it gets warmer, with the liquid on the right.
      const long = Math.hypot(warmerX, warmerY);
      if (long > 0) way = [warmerY / long, -warmerX / long];
    }
    return { x: x + (across ? t * step : 0), y: y + (across ? 0 : t * step), way };
  };
  const short = (n: number) => Math.round(n * 100) / 100;
  /** Where the curve between two crossings bends near the first one: a third of the way along. It is asked for from both ends. */
  const bend = (at: Crossing, to: Crossing, onward: 1 | -1): string => {
    const [dx, dy] = [to.x - at.x, to.y - at.y];
    const third = (Math.hypot(dx, dy) / 3) * onward;
    // Where two lines are about to meet, nobody can tell which way it goes. Straight on, then.
    const known = at.way && (at.way[0] * dx + at.way[1] * dy) * onward > 0;
    const [x, y] = known ? [at.way![0] * third, at.way![1] * third] : [dx / 3, dy / 3];
    return `${short(at.x + x)} ${short(at.y + y)}`;
  };

  let path = '';
  for (let start = 0; start < next.length; start++) {
    if (next[start]! < 0) continue;
    const loop: Crossing[] = [];
    for (let edge = start; next[edge]! >= 0; ) {
      loop.push(place(edge));
      const after = next[edge]!;
      next[edge] = -1;
      edge = after;
    }
    if (loop.length < 3) continue;
    path += `M${short(loop[0]!.x)} ${short(loop[0]!.y)}`;
    loop.forEach((from, k) => {
      const to = loop[(k + 1) % loop.length]!;
      path += `C${bend(from, to, 1)} ${bend(to, from, -1)} ${short(to.x)} ${short(to.y)}`;
    });
    path += 'Z';
  }
  return path;
}
