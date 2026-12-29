import { useEffect, useState, type CSSProperties } from 'react';

export interface CutSpec {
  /** Where the cut crosses the word, in percent of its width. */
  at: number;
  /** How far the cut leans, in percent. */
  lean?: number;
  /** How far the part after the cut slips, in em. */
  slip: number;
  /** Draw the hairline that made the cut. */
  line?: boolean;
}

/** Where a cut goes through these words, in this font, without leaving a crumb of a letter behind. Found by trying every position. */
const CLEAN: Record<string, number[]> = {
  Sentry: [26.5, 62],
  Bell: [50.5],
  Brewing: [54],
  'Bad Moon': [23, 70],
  Rising: [60.5],
  'your seats': [63.5],
  screen: [52.5],
  guide: [64],
  'is who': [53],
  yet: [47],
  answer: [54],
  moment: [47.5],
  'to see': [43],
};

/** A word sliced by fine lines, each piece slightly out of place, like glass cut with a wire. */
export function Cut({ text, cuts: wanted, className }: { text: string; cuts: CutSpec[]; className?: string }) {
  const cuts = wanted.map((cut, i) => ({ ...cut, at: CLEAN[text]?.[i] ?? cut.at }));
  const edges = [{ at: -20, lean: 0, slip: 0 }, ...cuts, { at: 120, lean: 0, slip: 0 }];
  return (
    <span className={`cut ${className ?? ''}`}>
      <span className="sr-only">{text}</span>
      {edges.slice(0, -1).map((from, i) => {
        const to = edges[i + 1]!;
        const a = from.lean ?? 0;
        const b = to.lean ?? 0;
        const style: CSSProperties = {
          clipPath: `polygon(${from.at + a}% -40%, ${to.at + b}% -40%, ${to.at - b}% 140%, ${from.at - a}% 140%)`,
          transform: `translateY(${from.slip}em)`,
          '--i': i,
        } as CSSProperties;
        return (
          <span key={i} aria-hidden="true" className="cut__piece" style={style}>
            {text}
          </span>
        );
      })}
      {cuts.map((cut, i) =>
        cut.line === false ? null : (
          <i key={`l${i}`} aria-hidden="true" className="cut__line" style={{ left: `${cut.at}%`, '--lean': cut.lean ?? 0 } as CSSProperties} />
        ),
      )}
    </span>
  );
}

/** Rays around a point. Alternating lengths keep it from looking like a loading spinner. */
export function Burst({ rays = 26, className, inner = 3 }: { rays?: number; className?: string; inner?: number }) {
  const lines = Array.from({ length: rays }, (_, i) => {
    const angle = (i / rays) * Math.PI * 2;
    const reach = i % 2 === 0 ? 49 : 45;
    const point = (r: number) => `${(50 + Math.sin(angle) * r).toFixed(2)} ${(50 - Math.cos(angle) * r).toFixed(2)}`;
    return `M${point(inner)}L${point(reach)}`;
  }).join('');
  return (
    <svg viewBox="0 0 100 100" className={`burst ${className ?? ''}`} aria-hidden="true">
      <path d={lines} />
    </svg>
  );
}

/** Longer than the line takes to fade, because a slow screen is late to begin. See `.marquee__track`. */
const FADE_MS = 750;

/**
 * Words that run along the edge of the screen, the same few over and over, to fill the widest one.
 *
 * `once` is for something that is said in passing. It comes up once each time round, near the beginning, where it can be seen even
 * if nothing moves. All the words after it have to make room, and would jump. So the line fades out, and comes back with it.
 */
export function Marquee({ items, once, className }: { items: string[]; once?: string | null; className?: string }) {
  const line = (words: string[]) => words.map((word) => `${word}  /  `).join('');
  const passing = once || null;
  const [shown, setShown] = useState(passing);
  const run = line(items) + line(shown ? [shown] : []) + line(items).repeat(Math.max(1, Math.ceil(14 / items.length) - 1));
  useEffect(() => {
    if (shown === passing) return;
    // Without movement nothing jumps, and nothing fades either.
    const timer = setTimeout(() => setShown(passing), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FADE_MS);
    return () => clearTimeout(timer);
  }, [shown, passing]);
  return (
    <div className={`marquee micro ${className ?? ''}`}>
      <span className="sr-only">{[...items, ...(passing ? [passing] : [])].join('. ')}</span>
      <div aria-hidden="true" className="marquee__track" data-fading={shown === passing ? undefined : ''}>
        <span>{run}</span>
        <span>{run}</span>
      </div>
    </div>
  );
}
