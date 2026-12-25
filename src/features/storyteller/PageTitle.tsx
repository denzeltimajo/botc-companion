import type { ReactNode } from 'react';
import { Cut } from '../../ui/Type';
import { MuteDay } from './MuteDay';

/**
 * Two staggered lines of display type, the second pushed across the page. A button can sit in the free corner, next to the
 * music's switch. `quiet` leaves that out.
 */
export function PageTitle({ lines, note, quiet = false, children }: { lines: [string, string]; note?: string; quiet?: boolean; children?: ReactNode }) {
  return (
    <header className="title">
      <h1 className="display">
        <span>{lines[0]}</span>{' '}
        <span>
          <Cut text={lines[1]} cuts={[{ at: 57, lean: 2, slip: 0.05 }]} />
        </span>
      </h1>
      {note && <p className="micro">{note}</p>}
      <div className="title__corner">
        {children}
        {!quiet && <MuteDay />}
      </div>
    </header>
  );
}
