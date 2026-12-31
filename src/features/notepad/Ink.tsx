import { memo, useEffect, useRef } from 'react';
import { pathOf, thin, type Pen, type Stroke } from './drawing';
import { MARGIN, TOP } from './page';

export type Tool = Pen | 'eraser';

/** How far from a line the eraser still gets it. A finger is not a needle. */
const REACH = 9;
/** Two fingers rarely land at the same moment. Up to here, a line is taken back if a second one joins in. */
const TOGETHER = { ms: 250, way: 12 };

interface Props {
  strokes: readonly Stroke[];
  /** Null while somebody is typing. The drawing is only there to be seen then. */
  tool: Tool | null;
  /** The page may be shown smaller than it is. */
  scale: number;
  onDraw: (stroke: Stroke) => void;
  /** From one place to the next. `begins` with the first one after the eraser goes down. */
  onErase: (from: [number, number], to: [number, number], reach: number, begins: boolean) => void;
  onScroll: (by: number) => void;
}

interface Line {
  pointer: number;
  touch: boolean;
  since: number;
  points: number[];
}

const Drawn = memo(({ stroke }: { stroke: Stroke }) => <path className="notepad__line" data-pen={stroke.pen} d={pathOf(stroke.points)} />);

/**
 * A sheet of glass on top of the text. One finger draws, and two fingers scroll. As soon as somebody uses a stylus, only the
 * stylus draws, because then the side of a hand is on the glass as well.
 */
export function Ink({ strokes, tool, scale, onDraw, onErase, onScroll }: Props) {
  const glass = useRef<SVGSVGElement>(null);
  const wet = useRef<SVGPathElement>(null);
  const rubber = useRef<SVGCircleElement>(null);
  const line = useRef<Line | null>(null);
  /** Where every finger on the glass was last. */
  const fingers = useRef(new Map<number, number>());
  const stylus = useRef(false);

  // An iPad would take what a stylus does above a text field for handwriting, and other phones for scrolling.
  useEffect(() => {
    if (!tool) {
      stylus.current = false;
      return;
    }
    const element = glass.current!;
    const keep = (e: TouchEvent) => e.preventDefault();
    element.addEventListener('touchmove', keep, { passive: false });
    return () => element.removeEventListener('touchmove', keep);
  }, [tool === null]);

  const spot = (e: { clientX: number; clientY: number }): [number, number] => {
    const { left, top } = glass.current!.getBoundingClientRect();
    return [(e.clientX - left) / scale - MARGIN, (e.clientY - top) / scale - TOP];
  };
  const rub = (from: [number, number], to: [number, number], begins: boolean) => {
    rubber.current?.setAttribute('cx', `${to[0]}`);
    rubber.current?.setAttribute('cy', `${to[1]}`);
    onErase(from, to, REACH, begins);
  };
  const lift = () => {
    line.current = null;
    wet.current?.removeAttribute('d');
    rubber.current?.removeAttribute('cx');
  };

  const down = (e: React.PointerEvent) => {
    if (!tool || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const touch = e.pointerType === 'touch';
    const now = line.current;
    if (touch) {
      if (now && !now.touch) return;
      fingers.current.set(e.pointerId, e.clientY);
      if (stylus.current) return;
      if (fingers.current.size > 1) {
        const [x = 0, y = 0] = now?.points ?? [];
        const far = now?.points.some((at, i) => Math.abs(at - (i % 2 ? y : x)) > TOGETHER.way);
        // They are drawing, and something else has come too close to the glass.
        if (now && far && performance.now() - now.since > TOGETHER.ms) return;
        return lift();
      }
    } else {
      stylus.current = e.pointerType === 'pen';
      if (now) lift();
    }
    glass.current!.setPointerCapture(e.pointerId);
    const at = spot(e);
    line.current = { pointer: e.pointerId, touch, since: performance.now(), points: [...at] };
    if (tool === 'eraser') rub(at, at, true);
    else wet.current?.setAttribute('d', pathOf([...at, ...at]));
  };

  const move = (e: React.PointerEvent) => {
    const now = line.current;
    if (now?.pointer !== e.pointerId) {
      const before = fingers.current.get(e.pointerId);
      if (before === undefined || now) return;
      fingers.current.set(e.pointerId, e.clientY);
      return onScroll((before - e.clientY) / fingers.current.size);
    }
    // A quick finger is in several places between two pictures.
    const steps = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const step of steps.length > 0 ? steps : [e.nativeEvent]) {
      const at = spot(step);
      const from = now.points.slice(-2) as [number, number];
      if (Math.hypot(at[0] - from[0], at[1] - from[1]) < 0.5) continue;
      if (tool === 'eraser') {
        now.points = at;
        rub(from, at, false);
      } else now.points.push(...at);
    }
    if (tool !== 'eraser') wet.current?.setAttribute('d', pathOf(now.points));
  };

  const up = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    const now = line.current;
    if (now?.pointer !== e.pointerId) return;
    lift();
    if (!tool || tool === 'eraser') return;
    const { points } = now;
    // A tap is a dot.
    onDraw({ pen: tool, points: points.length > 2 ? thin(points) : thin([points[0]!, points[1]!, points[0]! + 0.1, points[1]!]) });
  };

  /** The phone has something else in mind with this finger, such as going back a page. */
  const cancel = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (line.current?.pointer === e.pointerId) lift();
  };

  return (
    <svg ref={glass} className="notepad__ink" data-tool={tool ?? undefined} aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onContextMenu={(e) => e.preventDefault()}>
      <g transform={`translate(${MARGIN} ${TOP})`}>
        {strokes.map((stroke, i) => (
          <Drawn key={i} stroke={stroke} />
        ))}
        {tool && tool !== 'eraser' && <path ref={wet} className="notepad__line" data-pen={tool} />}
        {tool === 'eraser' && <circle ref={rubber} className="notepad__rubber" r={REACH} />}
      </g>
    </svg>
  );
}
