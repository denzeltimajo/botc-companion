import type { Size } from './fitRing';

/** What sets a phone in somebody's hands apart from the public screen. All in pixels, or as a share of a field. */
interface Measures {
  /** Between two fields, and between two types. */
  gap: number;
  between: number;
  /** The line above each type, and the letters on it. */
  heading: number;
  title: number;
  /** The lowest field a finger can hit, and how much lower they may get if all of them fit then. Otherwise the list scrolls. */
  lowest: number;
  least: number;
  /** The smallest letters an eye can read in the dark. */
  smallest: number;
  /** How many letters' heights a long name is wide, and how much of a field's height the letters and the icon may take. */
  wide: number;
  letters: number;
  icon: readonly [number, number];
  largest: number;
}

/** Washerwoman is almost 7 times as wide as its letters are high, and the few names that are longer get smaller letters. */
const inHand = ({ width, height }: Size): Measures => {
  const title = Math.max(13, Math.min(26, width * 0.042, height * 0.04));
  return { gap: 5, between: 12, heading: title * 1.25, title, lowest: 42, least: 38, smallest: 11, wide: 7.2, letters: 0.3, icon: [0.5, 0.48], largest: 30 };
};

/** Seen from a chair, so as large as they all fit. Scarlet Woman has to fit across, and Devil’s Advocate on two lines below its picture. */
const onWall = ({ width, height }: Size): Measures => {
  const unit = Math.min(width, height * 1.6) / 100;
  const title = unit * 3;
  return { gap: unit * 0.8, between: unit * 2.4, heading: title * 1.3, title, lowest: 0, least: 0, smallest: 0, wide: 7.9, letters: 0.195, icon: [0.46, 0.47], largest: Infinity };
};

export interface CastLayout {
  /** Tracks for a grid: fields, and the gaps between them. */
  columns: string;
  rows: string;
  /** For every type in order: where its heading stands, and each of its characters. Lines of the grid, counted from 1. */
  groups: Array<{ heading: { row: number; from: number; to: number }; fields: Array<{ row: number; column: number }> }>;
  letters: number;
  icon: number;
  title: number;
}

/**
 * Every way to put groups next to each other or below, without changing their order. The first one has all the width to itself,
 * or else shares it with all others. Townsfolk next to Outsiders, with something else below, would be harder to take in.
 */
const bandings = (count: number): number[][][] =>
  Array.from({ length: 2 ** Math.max(0, count - 1) }, (_, breaks) =>
    Array.from({ length: count }, (_, i) => i).reduce<number[][]>((bands, i) => {
      if (i === 0 || breaks & (1 << (i - 1))) bands.push([i]);
      else bands[bands.length - 1]!.push(i);
      return bands;
    }, []),
  ).filter((bands) => bands.length === 1 || bands[0]!.length === 1);

const total = (numbers: readonly number[]): number => numbers.reduce((sum, n) => sum + n, 0);

/**
 * Every character there is to choose from, each type below a heading of its own. All fields are equally large, and as large as
 * they can be: small types stand next to each other if that leaves more room. On a phone, the list scrolls if it has to.
 */
export function fitCast(counts: readonly number[], size: Size, large = false): CastLayout {
  const m = (large ? onWall : inHand)(size);
  const plan = (bands: number[][], columns: number) => {
    // As few rows for each band as its groups need to fit next to each other.
    const rows = bands.map((band) => Array.from({ length: Math.max(...counts) }, (_, i) => i + 1).find((n) => total(band.map((g) => Math.ceil(counts[g]! / n))) <= columns) ?? 0);
    if (rows.includes(0)) return null;
    const widths = bands.map((band, b) => band.map((g) => Math.ceil(counts[g]! / rows[b]!)));
    // Where one type ends and the next begins, the gap is wider, from top to bottom, so that all fields stay in line.
    const breaks = new Set(widths.flatMap((band) => band.slice(1).map((_, i) => total(band.slice(0, i + 1)))));
    const gaps = Array.from({ length: columns - 1 }, (_, i) => (breaks.has(i + 1) ? m.between : m.gap));
    const width = (size.width - total(gaps)) / columns;
    // Below each heading there is a gap as well.
    const free = size.height - bands.length * (m.heading + m.gap) - (bands.length - 1) * m.between - total(rows.map((n) => (n - 1) * m.gap));
    const height = free / total(rows);
    const fits = height >= m.least;
    const tall = fits ? height : m.lowest;
    return { bands, rows, widths, gaps, width, tall, fits, free, letters: Math.min((width - (large ? 0 : 6)) / m.wide, tall * m.letters, m.largest) };
  };
  const most = Math.min(14, total(counts));
  const plans = Array.from({ length: most }, (_, i) => i + 1).flatMap((columns) =>
    bandings(counts.length).flatMap((bands) => {
      const one = plan(bands, columns);
      return one && (columns === 1 || one.letters >= m.smallest) ? [one] : [];
    }),
  );
  const fitting = plans.filter((p) => p.fits);
  // If they cannot all be seen at once, the shortest list. Nobody sees a few hundredths in the letters, so then the highest fields.
  const shortest = Math.max(...plans.map((p) => p.free));
  const rest = fitting.length > 0 ? fitting : plans.filter((p) => p.free > shortest - 1);
  const readable = Math.max(...rest.map((p) => p.letters)) * 0.95;
  const best = rest.filter((p) => p.letters >= readable).reduce((a, b) => (b.tall > a.tall + 0.1 || (b.tall > a.tall - 0.1 && b.letters > a.letters) ? b : a));

  const groups: CastLayout['groups'] = [];
  const rows: string[] = [];
  const px = (n: number) => `${n.toFixed(1)}px`;
  best.bands.forEach((band, b) => {
    if (b > 0) rows.push(px(m.between));
    const top = rows.length + 1;
    rows.push(px(m.heading));
    for (let i = 0; i < best.rows[b]!; i++) rows.push(px(m.gap), best.fits ? 'minmax(0, 1fr)' : `${m.lowest}px`);
    band.forEach((g, i) => {
      const before = total(best.widths[b]!.slice(0, i));
      const across = best.widths[b]![i]!;
      groups.push({
        heading: { row: top, from: before * 2 + 1, to: (before + across) * 2 },
        fields: Array.from({ length: counts[g]! }, (_, n) => ({ row: top + 2 + Math.floor(n / across) * 2, column: (before + (n % across)) * 2 + 1 })),
      });
    });
  });
  return {
    columns: ['minmax(0, 1fr)', ...best.gaps.flatMap((gap) => [px(gap), 'minmax(0, 1fr)'])].join(' '),
    rows: rows.join(' '),
    groups,
    letters: best.letters,
    icon: Math.min(best.width * m.icon[0], best.tall * m.icon[1]),
    title: m.title,
  };
}
