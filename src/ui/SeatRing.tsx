import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useSize, useSizeOf } from '../app/hooks';
import { nearestFraction, wrap, type RingPoint } from '../game/ring';
import { fitClear, type FitOptions, type RingLayout, type Size } from './fitRing';

/** Below this size a second line under each token costs more than it gives. */
const ROOMY = 54;

/** Names inside the ovals need no room below them. */
const NO_LABEL: Size = { width: 0, height: 0 };

/** Width of a token divided by its height. Upright ovals on a phone, wide ones where names must be read from afar. */
const UPRIGHT = 0.78;

/**
 * Something that stands in the bottom right corner of the screen, in front of everything else. Nobody is seated under it. A new
 * object whenever its size may have changed.
 */
export const CornerContext = createContext<{ element: HTMLElement | null } | null>(null);

/** For the public screen: a name and some lines below it, as large a part of the picture on every television. */
export const roomFor =
  (width: number, lines: number) =>
  (across: number, down: number): Size => {
    const unit = Math.min(Math.max(across, down) / 178, Math.min(across, down) / 100);
    return { height: (4.4 + 2.9 * lines) * unit, width: width * unit };
  };

/** A line from one seat to another. */
export interface RingLink {
  from: string;
  to: string;
  className: string;
}

interface Props<T extends { id: string }> {
  seats: readonly T[];
  /** Fraction around the ring for a seat index. 0 is the top, clockwise. */
  place: (index: number, count: number) => number;
  render: (seat: T, index: number, layout: RingLayout) => ReactNode;
  children?: ReactNode;
  /** Fixed, or depending on the space available and on what there is to say at a seat. */
  labels?: Size | ((width: number, height: number, seat: T) => Size);
  /** Smaller labels to fall back to when the full ones would squeeze the tokens. */
  tightLabels?: Size;
  /** For labels with text that gets smaller along with the tokens, down to this size of a token. */
  textUntil?: number;
  /** The largest token, fixed or depending on the space available. */
  max?: number | ((width: number, height: number) => number);
  min?: number;
  /** Largest token as a share of the shorter side, to keep the middle of a wide screen free. */
  share?: number;
  squareness?: number;
  gap?: number;
  /**
   * Keeps rays and the hand out of the middle, for rings with large text inside. With `measured` they always end right before
   * what is really there, and otherwise only where it is unusually wide.
   */
  clearCentre?: boolean | 'measured';
  /** Token shape for the space available. */
  aspect?: (width: number, height: number) => number;
  /** Extra class for the ray that points at a seat, or null for no ray at all. */
  ray?: (seat: T, index: number) => string | null;
  /** Lines between seats, drawn on top of everything but the seats. */
  links?: readonly RingLink[];
  /** Seat the clock hand points at. */
  hand?: string | null;
  handMs?: number;
  /** Lets seats be dragged around the ring. */
  onMove?: (id: string, to: number) => void;
  className?: string;
}

export function SeatRing<T extends { id: string }>(props: Props<T>) {
  const { seats, place, render, children, ray, hand, onMove, className } = props;
  const { min = 30, share = 1, squareness = 2.3, gap = 4, textUntil } = props;
  const [ref, size] = useSize<HTMLDivElement>();
  const max = typeof props.max === 'function' ? props.max(size.width, size.height) : (props.max ?? 96);
  const [middle, content] = useSizeOf<HTMLDivElement>();
  const [drag, setDrag] = useState<{ id: string; order: string[]; x: number; y: number } | null>(null);
  const start = useRef<{ id: string; x: number; y: number } | null>(null);
  const moved = useRef(false);

  const aspect = props.aspect?.(size.width, size.height) ?? UPRIGHT;

  const order = drag ? drag.order : seats.map((s) => s.id);
  const labels = seats.map((seat) => (typeof props.labels === 'function' ? props.labels(size.width, size.height, seat) : (props.labels ?? NO_LABEL)));
  const labelWidth = Math.max(0, ...labels.map((label) => label.width));
  // In one string, like the places, because a new list would have everything measured again.
  const labelHeights = labels.map((label) => label.height).join();
  const { height: tightHeight = Infinity, width: tightWidth = 0 } = props.tightLabels ?? {};
  const count = seats.length;
  const placement = Array.from({ length: count }, (_, i) => place(i, count).toFixed(5)).join();

  // How far whatever stands in the corner of the screen reaches into this ring. Measured before anything is painted.
  const inCorner = useContext(CornerContext);
  const [corner, setCorner] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const ring = ref.current?.getBoundingClientRect();
    const taken = inCorner?.element?.getBoundingClientRect();
    if (!ring || !taken || ring.width === 0) return setCorner(null);
    // The whole picture may be enlarged.
    const scale = ring.width / size.width;
    setCorner({ width: Math.round((ring.right - taken.left) / scale), height: Math.round((ring.bottom - taken.top) / scale) });
  }, [inCorner, size.width, size.height]);

  const fitted = useMemo(
    () => {
      if (size.width <= 0 || size.height <= 0) return null;
      const at = placement.split(',').map(Number);
      const fit = (height: FitOptions['labelHeight'], width: number) =>
        fitClear(size, corner, count, (i) => at[i]!, {
          labelHeight: height,
          labelWidth: width,
          textUntil,
          max: Math.min(max, Math.min(size.width, size.height) * share),
          min,
          squareness,
          gap,
          aspect,
        });
      const full = fit(labelHeights.split(',').map(Number), labelWidth);
      return full.layout.token < ROOMY && tightHeight < full.layout.labelHeight ? fit(tightHeight, tightWidth) : full;
    },
    [size.width, size.height, corner?.width, corner?.height, count, placement, labelHeights, labelWidth, tightHeight, tightWidth, textUntil, max, min, share, squareness, gap, aspect],
  );

  const layout = fitted?.layout ?? null;
  const room = { width: size.width - (fitted?.right ?? 0), height: size.height - (fitted?.bottom ?? 0) };

  const pointer = (e: React.PointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    return { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 };
  };

  const dragProps = (seat: T) =>
    onMove && layout
      ? {
          onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
            if (e.button !== 0) return;
            start.current = { id: seat.id, ...pointer(e) };
            moved.current = false;
            e.currentTarget.setPointerCapture(e.pointerId);
          },
          onPointerMove: (e: React.PointerEvent) => {
            if (start.current?.id !== seat.id) return;
            const point = pointer(e);
            if (!moved.current && Math.hypot(point.x - start.current.x, point.y - start.current.y) < 8) return;
            moved.current = true;
            // Drop into whichever slot is nearest to the finger.
            const under = nearestFraction(point, layout.rx, layout.ry, squareness);
            let to = 0;
            let best = 2;
            for (let i = 0; i < count; i++) {
              const d = Math.abs(wrap(under - place(i, count) + 0.5) - 0.5);
              if (d < best) {
                best = d;
                to = i;
              }
            }
            const next = seats.map((s) => s.id).filter((id) => id !== seat.id);
            next.splice(to, 0, seat.id);
            setDrag({ id: seat.id, order: next, ...point });
          },
          onPointerUp: () => {
            start.current = null;
            if (drag) onMove(seat.id, drag.order.indexOf(seat.id));
            setDrag(null);
          },
          onPointerCancel: () => {
            start.current = null;
            setDrag(null);
          },
          // A drag must not also count as a tap on the seat.
          onClickCapture: (e: React.MouseEvent) => {
            if (moved.current) {
              e.preventDefault();
              e.stopPropagation();
              moved.current = false;
            }
          },
        }
      : {};

  const centre = layout && {
    width: Math.max(60, (layout.rx * 2 - layout.token * aspect) * 0.78),
    height: Math.max(60, (layout.ry * 2 - layout.token - layout.labelHeight) * 0.9),
  };
  /** Where a line pointing at a seat may begin, as a distance from the middle. */
  const lineStart = (point: RingPoint, length: number, share: number): number => {
    if (!props.clearCentre || !centre) return length * share;
    const angle = Math.atan2(point.y, point.x);
    const [across, down] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
    const margin = layout.token * 0.09;
    const words = Math.min((content.width / 2 + margin) / Math.max(across, 0.001), (content.height / 2 + margin) / Math.max(down, 0.001));
    if (props.clearCentre === 'measured') return content.width === 0 ? Infinity : Math.max(length * share, words);
    const hub = 1 / Math.hypot(across / (centre.width * 0.32), down / (centre.height * 0.52));
    return Math.max(length * share, Math.min(Math.max(hub, words), length - layout.token * 0.14));
  };

  return (
    <div ref={ref} className={`ring ${className ?? ''}`} data-draggable={onMove ? '' : undefined}>
      {fitted && layout && (
        <div className="ring__room" style={{ right: fitted.right, bottom: fitted.bottom }}>
          <Rays layout={layout} aspect={aspect} size={room} start={lineStart} classes={ray ? seats.map(ray) : null} allOrNone={props.clearCentre === 'measured'} />
          <Hand layout={layout} aspect={aspect} start={lineStart} index={hand ? order.indexOf(hand) : -1} ms={props.handMs ?? 400} />
          {props.links && <Links links={props.links} order={order} layout={layout} aspect={aspect} size={room} />}
          <div
            className="ring__centre"
            data-wide={centre!.width > centre!.height * 1.6 ? '' : undefined}
            style={
              {
                '--cw': `${centre!.width}px`,
                '--ch': `${centre!.height}px`,
              } as CSSProperties
            }
          >
            {props.clearCentre ? <div ref={middle}>{children}</div> : children}
          </div>
          <ul className="ring__seats">
            {seats.map((seat) => {
              const index = order.indexOf(seat.id);
              const point = drag?.id === seat.id ? drag : layout.points[index]!;
              return (
                <li
                  key={seat.id}
                  className="ring__seat"
                  data-dragging={drag?.id === seat.id ? '' : undefined}
                  style={
                    {
                      transform: `translate(-50%, -50%) translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px)`,
                      '--t': `${layout.token}px`,
                      '--aspect': aspect,
                      '--label': `${layout.labelWidth}px`,
                      '--label-height': `${layout.labelHeight}px`,
                    } as CSSProperties
                  }
                  {...dragProps(seat)}
                >
                  {render(seat, index, layout)}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Distance from the middle of a token to its rim, looking towards the middle of the ring. */
function edge(point: RingPoint, token: number, aspect: number): number {
  const angle = Math.atan2(point.y, point.x);
  const a = (token * aspect) / 2;
  const b = token / 2;
  return (a * b) / Math.hypot(b * Math.cos(angle), a * Math.sin(angle));
}

type LineStart = (point: RingPoint, length: number, share: number) => number;

interface RaysProps {
  layout: RingLayout;
  aspect: number;
  size: { width: number; height: number };
  start: LineStart;
  classes: Array<string | null> | null;
  /** Where the middle leaves no room for somebody's line, nobody gets one. */
  allOrNone: boolean;
}

/** One ray per seat, pointing at it. */
function Rays({ layout, aspect, size, start, classes, allOrNone }: RaysProps) {
  if (!classes) return null;
  const rays = layout.points.flatMap((point, i) => {
    const className = classes[i];
    if (className === null || className === undefined) return [];
    const distance = Math.max(1, Math.hypot(point.x, point.y));
    const to = distance - edge(point, layout.token, aspect) - layout.token * (aspect > 1 ? 0.12 : 0.26) - layout.labelHeight * 0.5;
    const from = start(point, to, 0.62);
    const at = (r: number) => [size.width / 2 + (point.x / distance) * r, size.height / 2 + (point.y / distance) * r] as const;
    return [{ i, className, length: to - from, from: at(from), to: at(to) }];
  });
  if (allOrNone && rays.some((ray) => ray.length < layout.token * 0.08)) return null;
  return (
    <svg className="ring__rays" width={size.width} height={size.height} aria-hidden="true">
      {rays.map(({ i, className, from, to }) => (
        <line key={i} className={className} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
      ))}
    </svg>
  );
}

/** Lines that bend towards the middle, so that they pass in front of nobody on their way. */
function Links({ links, order, layout, aspect, size }: { links: readonly RingLink[]; order: string[]; layout: RingLayout; aspect: number; size: { width: number; height: number } }) {
  const lift = layout.labelHeight / 2;
  return (
    <svg className="ring__links" width={size.width} height={size.height} aria-hidden="true">
      <g transform={`translate(${size.width / 2} ${size.height / 2 - lift})`}>
        {links.map(({ from, to, className }) => {
          const a = layout.points[order.indexOf(from)];
          const b = layout.points[order.indexOf(to)];
          if (!a || !b) return null;
          // Between neighbors almost straight, and further round the table the longer the way is.
          const way = Math.hypot(a.x - b.x, a.y - b.y) / (2 * Math.hypot(layout.rx, layout.ry));
          const pull = Math.max(0.4, Math.min(0.9, 1.05 - 1.1 * way));
          const bend = { x: ((a.x + b.x) / 2) * pull, y: ((a.y + b.y) / 2) * pull };
          const rim = (p: RingPoint, gap: number): RingPoint => {
            const away = { x: bend.x - p.x, y: bend.y - p.y };
            const far = Math.max(1, Math.hypot(away.x, away.y));
            const out = edge(away, layout.token, aspect) + gap;
            return { x: p.x + (away.x / far) * out, y: p.y + (away.y / far) * out };
          };
          const start = rim(a, layout.token * 0.06);
          const end = rim(b, layout.token * 0.13);
          const turn = (Math.atan2(end.y - bend.y, end.x - bend.x) * 180) / Math.PI;
          const head = layout.token * 0.13;
          const at = (p: RingPoint) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
          return (
            <g key={`${from}>${to}`} className={className} style={{ '--w': `${Math.max(1.5, layout.token * 0.032)}px` } as CSSProperties}>
              <path pathLength={1} d={`M${at(start)}Q${at(bend)} ${at(end)}`} />
              <path className="ring__tip" transform={`translate(${at(end)}) rotate(${turn.toFixed(1)})`} d={`M${-head} ${-head * 0.8}L0 0L${-head} ${head * 0.8}`} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** Always turns clockwise, like a clock, including past the top. */
function Hand({ layout, aspect, start, index, ms }: { layout: RingLayout; aspect: number; start: LineStart; index: number; ms: number }) {
  const turned = useRef(0);
  const point = layout.points[index];
  if (!point) {
    return <div className="ring__hand" data-off="" style={{ transform: `rotate(${turned.current}deg)`, width: 0 }} />;
  }
  const target = (Math.atan2(point.y, point.x) * 180) / Math.PI;
  const forward = ((target - turned.current) % 360 + 360) % 360;
  // Stepping back one seat should turn back, not almost all the way round.
  turned.current += forward > 300 ? forward - 360 : forward;
  const length = Math.hypot(point.x, point.y) - edge(point, layout.token, aspect) - 8;
  return (
    <div
      className="ring__hand"
      style={
        {
          transform: `rotate(${turned.current.toFixed(2)}deg)`,
          width: Math.max(0, length),
          transitionDuration: `${ms}ms`,
          // The part nearest the middle stays invisible, so the hand never crosses the count.
          '--from': `${((start(point, length, 0.46) / Math.max(1, length)) * 100).toFixed(1)}%`,
        } as CSSProperties
      }
    />
  );
}
