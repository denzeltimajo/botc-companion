import { Cut } from '../../ui/Type';

/** Two staggered lines of display type, the second pushed across the page. */
export function PageTitle({ lines, note }: { lines: [string, string]; note?: string }) {
  return (
    <header className="title">
      <h1 className="display">
        <span>{lines[0]}</span>{' '}
        <span>
          <Cut text={lines[1]} cuts={[{ at: 57, lean: 2, slip: 0.05 }]} />
        </span>
      </h1>
      {note && <p className="micro">{note}</p>}
    </header>
  );
}
