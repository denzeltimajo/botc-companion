import { Component, createRef, type CSSProperties, type ReactNode } from 'react';
import type { PublicState } from '../../game/publicState';

/** Once around, clockwise from the middle of the upper side. */
const FRAME = 'M50 2H98V98H2V2Z';
/** What stays open between two pieces, as a part of the way around. */
const GAP = 0.018;

/**
 * A frame around the code that everybody has to scan, with one piece for every player, on the side where they sit. As long as
 * somebody has not scanned it, their piece glows and fades, together with their name. After that it stays lit, and once nobody
 * is missing the frame closes.
 */
export function RollCall({ seats, ready, done, place }: { seats: PublicState['seats']; ready: readonly string[]; done: boolean; place: (index: number, count: number) => number }) {
  const piece = 1 / seats.length - GAP;
  const pieces = seats.flatMap((seat, i) => {
    if (seat.empty) return [];
    const at = place(i, seats.length);
    return [
      {
        id: seat.id,
        line: {
          d: FRAME,
          pathLength: 1,
          strokeDasharray: `${piece.toFixed(4)} ${(1 - piece).toFixed(4)}`,
          strokeDashoffset: (piece / 2 - at).toFixed(4),
          style: { '--at': at } as CSSProperties,
        },
      },
    ];
  });
  // Two drawings, one on top of the other. A television has little to do with a frame that glows as a whole, and a lot with pieces that do.
  return (
    <>
      <svg className="roll roll--call" viewBox="0 0 100 100" aria-hidden="true" data-done={done ? '' : undefined}>
        {pieces.map(({ id, line }) => (
          <path key={id} {...line} />
        ))}
      </svg>
      <svg className="roll roll--lit" viewBox="0 0 100 100" aria-hidden="true">
        {pieces.map(({ id, line }) => (
          <path key={id} {...line} data-lit={ready.includes(id) ? '' : undefined} />
        ))}
        <path className="roll__whole" d={FRAME} data-lit={done ? '' : undefined} />
      </svg>
    </>
  );
}

interface GlideProps {
  /** Where it stands. */
  at: string;
  className: string;
  children: ReactNode;
}

/** Holds a code. When its place changes, it can be seen to move there, so that nobody takes the new one for the old one. */
export class Glide extends Component<GlideProps> {
  private readonly box = createRef<HTMLDivElement>();

  private code(): DOMRect | null {
    return this.box.current?.querySelector('.qr')?.getBoundingClientRect() ?? null;
  }

  override getSnapshotBeforeUpdate(last: GlideProps): DOMRect | null {
    return last.at === this.props.at ? null : this.code();
  }

  override componentDidUpdate(_props: GlideProps, _state: unknown, from: DOMRect | null): void {
    const [box, to] = [this.box.current, this.code()];
    if (!from || !box || !to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // The whole picture may be enlarged.
    const enlarged = box.getBoundingClientRect().width / box.offsetWidth;
    const x = (from.left + from.width / 2 - to.left - to.width / 2) / enlarged;
    const y = (from.top + from.height / 2 - to.top - to.height / 2) / enlarged;
    box.animate([{ transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` }, { transform: 'none' }], { duration: 900, easing: 'cubic-bezier(0.3, 0.7, 0.1, 1)' });
  }

  override render() {
    return (
      <div ref={this.box} className={this.props.className}>
        {this.props.children}
      </div>
    );
  }
}
