/** The page, in pixels. The style sheet has the same numbers. */
export const LINE = 24;
/** Left and right of the text. */
export const MARGIN = 16;
/** Above the first line. */
export const TOP = 8;

/** A line with more than this is hard to read, on any screen. */
const WIDEST = 720;
/** What there is room for next to the guide, on a computer. */
const PANEL = 464;
/** How much wider than its letters a page is, in letters. An iPhone keeps a few pixels of every text field to itself. */
export const SLACK = 0.8;

/**
 * How many letters go on a line. On a phone or a tablet it is as many as fit when it is held upright, however it is held now.
 * That way the text does not move away from what is drawn around it.
 */
export function columnsFor(room: number, letter: number, touch: boolean, screen: { width: number; height: number }): number {
  const width = Math.min(room, touch ? Math.min(WIDEST, screen.width, screen.height) : PANEL);
  return Math.max(8, Math.floor((width - 2 * MARGIN) / letter - SLACK));
}

/** How wide a page with that many letters on a line is. */
export const widthOf = (columns: number, letter: number): number => (columns + SLACK) * letter + 2 * MARGIN;
