import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asDrawing, bottomOf, boxOf, makeWay, pathOf, thin, touches, type Layout, type Stroke } from '../../src/features/notepad/drawing';
import { LINE, columnsFor, widthOf } from '../../src/features/notepad/page';
import { ending, namesIn, suggest } from '../../src/features/notepad/suggest';
import { TB_IDS, type RoleId } from '../../src/game/types';
import { browser } from './browser';

const players = ['Ana', 'Ben', 'Den T', 'Den', 'Zoë', 'Anne-Marie', 'Scarlett'];
const roles: RoleId[] = [...TB_IDS, 'devilsadvocate', 'po'];
/** What is offered while the caret is at the bar, or at the end. */
const offers = (typed: string, known = { players, roles }) => {
  const at = typed.includes('|') ? typed.indexOf('|') : typed.length;
  return suggest(typed.replace('|', ''), at, at, known);
};
const names = (typed: string) => offers(typed).map(({ name }) => name);
/** The notes after the first one has been put in. */
const after = (typed: string) => {
  const text = typed.replace('|', '');
  const [first] = offers(typed);
  return first && `${text.slice(0, first.from)}${first.name}${ending(text.slice(first.to))}${text.slice(first.to)}`;
};

describe('names while somebody types', () => {
  it('finishes a player or a character from the first letters', () => {
    expect(names('fo')).toEqual(['Fortune Teller']);
    expect(names('Ben is the un')).toEqual(['Undertaker']);
    expect(names('zo')).toEqual(['Zoë']);
    expect(after('Ben is the un')).toBe('Ben is the Undertaker ');
    // Players first, because there are fewer of them, and they are written down more often.
    expect(names('s').slice(0, 2)).toEqual(['Scarlett', 'Slayer']);
  });

  it('does not mind capitals, accents or apostrophes', () => {
    for (const typed of ['zoe', 'ZOE', 'zoé']) expect(names(typed)).toEqual(['Zoë']);
    for (const typed of ['devils', 'devil’s', "devil's a", 'DEVILS AD']) expect(names(typed)[0]).toBe('Devil’s Advocate');
    expect(after('i trust ana')).toBe('i trust Ana ');
  });

  it('knows names of several words from any of them, and by their initials', () => {
    expect(names('tell')).toEqual(['Fortune Teller']);
    expect(names('marie')).toEqual(['Anne-Marie']);
    expect(names('ft')).toEqual(['Fortune Teller']);
    expect(names('is she the sw')).toEqual(['Scarlet Woman']);
    // As far back as it makes sense, so it is not about Washerwomen first.
    expect(names('Ben, Scarlet W')).toEqual(['Scarlet Woman', 'Washerwoman']);
    expect(after('Ben, scarlet w')).toBe('Ben, Scarlet Woman ');
    expect(names('Scarlet ')[0]).toBe('Scarlet Woman');
  });

  it('puts the name that is already complete first, and offers nothing that is there already', () => {
    expect(names('den')).toEqual(['Den', 'Den T']);
    expect(names('Den')).toEqual(['Den T']);
    expect(names('po')).toEqual(['Po', 'Poisoner']);
    expect(names('Imp')).toEqual([]);
    expect(names('The Scarlet Woman')).toEqual([]);
    expect(names('Scar|let Woman')).toEqual(['Scarlett']);
    expect(names('xyz')).toEqual([]);
  });

  it('offers everybody where a name could begin, players in seat order and then the guide', () => {
    const everybody = [...players, 'Washerwoman', 'Librarian'];
    for (const typed of ['', 'Ana ', 'Ana: Chef\n', 'It is Ben. ', 'not (', 'x |Ana']) expect(names(typed).slice(0, 9)).toEqual(everybody);
    expect(names('')).toHaveLength(players.length + roles.length);
    // Two people with the same name are one name.
    expect(offers('', { players: ['Ana', 'Ana'], roles: [] })).toHaveLength(1);
  });

  it('replaces a selection, and all of a word that somebody goes back into', () => {
    expect(suggest('Ana is good', 0, 3, { players, roles })[1]).toEqual({ name: 'Ben', from: 0, to: 3 });
    expect(after('Un|dretaker said so')).toBe('Undertaker said so');
    expect(after('Un|dretaker, said so')).toBe('Undertaker, said so');
  });

  it('only looks at the line with the caret', () => {
    expect(names('Scarlet\nw')).toEqual(['Washerwoman', 'Scarlet Woman']);
    expect(after('fo|\nBen')).toBe('Fortune Teller \nBen');
  });
});

describe('names that this phone has not been told', () => {
  it('are found in the notes once they have been typed', () => {
    expect(namesIn('Ana: Chef\nBen says that Cem is evil', -1, TB_IDS)).toEqual(['Ana', 'Cem']);
    expect(namesIn('Zoë - poisoned?\nI trust Anne and Finn, not O’Neil', -1, TB_IDS)).toEqual(['Zoë', 'Anne', 'Finn', 'O’Neil']);
  });

  it('are not words that only begin a sentence, characters, or abbreviations', () => {
    expect(namesIn('Maybe. The Imp? Who knows! Nobody\nSo quiet\nI said FT, OK', -1, TB_IDS)).toEqual([]);
  });

  it('do not include the word that is still being typed', () => {
    const text = 'I trust Ann';
    expect(namesIn(text, text.length, TB_IDS)).toEqual([]);
    expect(namesIn(`${text} `, text.length + 1, TB_IDS)).toEqual(['Ann']);
  });
});

describe('the page', () => {
  it('has the same number of letters on a line however a phone or a tablet is held', () => {
    for (const [short, long] of [[320, 568], [390, 844], [412, 915], [820, 1180]] as const) {
      const upright = columnsFor(short, 9.6, true, { width: short, height: long });
      // An iPhone always gives the size of an upright screen, and an Android phone the one it has now.
      expect(columnsFor(long, 9.6, true, { width: short, height: long })).toBe(upright);
      expect(columnsFor(long, 9.6, true, { width: long, height: short })).toBe(upright);
      expect(widthOf(upright, 9.6)).toBeLessThanOrEqual(short);
      expect(widthOf(upright + 1, 9.6)).toBeGreaterThan(Math.min(short, 720));
    }
  });

  it('is as wide next to the guide as on top of it', () => {
    const screen = { width: 1440, height: 900 };
    expect([464, 479, 900].map((room) => columnsFor(room, 9.6, false, screen))).toEqual([44, 44, 44]);
    expect(columnsFor(300, 9.6, false, screen)).toBeLessThan(30);
  });
});

const line = (...points: number[]): Stroke => ({ pen: 'white', points });
const circle = (x: number, y: number, r: number): Stroke =>
  line(...Array.from({ length: 25 }, (_, i) => [x + r * Math.cos((i / 12) * Math.PI), y + r * Math.sin((i / 12) * Math.PI)]).flat().map((n) => Math.round(n * 10) / 10));

const pairs = (points: readonly number[]) => Array.from({ length: points.length / 2 }, (_, i) => [points[2 * i]!, points[2 * i + 1]!] as const);
/** As a finger goes that is in no hurry. */
const everyPixel = (points: readonly number[]) =>
  pairs(points).flatMap(([x, y], i, all) => {
    const [ax, ay] = all[i - 1] ?? [x, y];
    const steps = Math.max(1, Math.ceil(Math.hypot(x - ax, y - ay)));
    return Array.from({ length: steps }, (_, k) => [ax + ((x - ax) * (k + 1)) / steps, ay + ((y - ay) * (k + 1)) / steps]).flat();
  });
/** Points all along a path. */
const along = (path: string): number[] => {
  let [x, y] = [0, 0];
  return [...path.matchAll(/([MLQ])([^MLQ]+)/g)].flatMap(([, command, rest]) => {
    const [a = 0, b = 0, c = a, d = b] = rest!.split(' ').map(Number);
    const [fromX, fromY] = [x, y];
    [x, y] = [c, d];
    if (command !== 'Q') return [x, y];
    return Array.from({ length: 8 }, (_, k) => (k + 1) / 8).flatMap((t) => [(1 - t) ** 2 * fromX + 2 * t * (1 - t) * a + t * t * c, (1 - t) ** 2 * fromY + 2 * t * (1 - t) * b + t * t * d]);
  });
};

describe('a drawing', () => {
  it('keeps the shape of a line with far fewer points', () => {
    const wave = Array.from({ length: 300 }, (_, i) => [i, 100 + 40 * Math.sin(i / 25)]).flat();
    const less = thin(wave);
    expect(less.length).toBeLessThan(wave.length / 5);
    expect([less.slice(0, 2), less.slice(-2)]).toEqual([[0, 100], [299, Math.round((100 + 40 * Math.sin(299 / 25)) * 10) / 10]]);
    for (let i = 0; i < wave.length; i += 2) expect(touches(line(...less), wave[i]!, wave[i + 1]!, wave[i]!, wave[i + 1]!, 0.5)).toBe(true);
    // Straight on is two points, and back again is three.
    expect(thin([0, 0, 10, 0, 20, 0, 30, 0])).toEqual([0, 0, 30, 0]);
    expect(thin([0, 0, 10, 0, 20, 0, 10, 0, 0, 0])).toEqual([0, 0, 20, 0, 0, 0]);
  });

  it('goes from the first point to the last, and a tap is a dot', () => {
    // Straight on, then round a corner of 90 degrees.
    expect(pathOf([0, 0, 10, 0, 20, 0])).toBe('M0 0L5 0Q10 0 15 0L20 0');
    expect(pathOf([0, 0, 20, 0, 20, 20])).toBe('M0 0L17.7 0Q20 0 20 2.3L20 20');
    expect(pathOf([5, 5, 5.1, 5])).toBe('M5 5L5.1 5');
  });

  it('still looks like what was written once most of its points are gone', () => {
    const letters = { Z: [0, 0, 20, 0, 0, 28, 20, 28], A: [0, 28, 10, 0, 20, 28], M: [0, 28, 2, 0, 10, 20, 18, 0, 20, 28], E: [18, 0, 0, 1, 0, 28, 19, 27] };
    for (const [letter, corners] of Object.entries({ ...letters, O: circle(40, 40, 12).points, table: circle(150, 150, 120).points })) {
      const finger = everyPixel(corners);
      const line = everyPixel(along(pathOf(thin(finger))));
      const missed = pairs(finger).map(([x, y]) => Math.min(...pairs(line).map(([a, b]) => Math.hypot(a - x, b - y))));
      expect(Math.max(...missed), letter).toBeLessThan(1.5);
    }
  });

  it('is round where the finger went round', () => {
    const line = pairs(along(pathOf(thin(everyPixel(Array.from({ length: 721 }, (_, i) => [150 + 120 * Math.cos((i / 360) * Math.PI), 150 + 120 * Math.sin((i / 360) * Math.PI)]).flat())))));
    const turns = line.slice(2).map(([x, y], i) => {
      const [[ax, ay], [bx, by]] = [line[i]!, line[i + 1]!];
      const turn = Math.atan2(y - by, x - bx) - Math.atan2(by - ay, bx - ax);
      return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    });
    // No corner of more than two degrees anywhere.
    expect(Math.max(...turns)).toBeLessThan((2 / 180) * Math.PI);
  });

  it('is rubbed out where the eraser comes across a line, however fast it goes', () => {
    const stroke = line(0, 0, 100, 0);
    expect(touches(stroke, 50, 5, 50, 5, 9)).toBe(true);
    expect(touches(stroke, 50, 12, 50, 12, 9)).toBe(false);
    expect(touches(stroke, 50, -200, 60, 200, 9)).toBe(true);
    expect(touches(stroke, 120, -200, 120, 200, 9)).toBe(false);
  });

  it('is read again as far as it makes sense', () => {
    const good = line(1, 2, 3, 4);
    expect(asDrawing({ columns: 36, strokes: [good, { pen: 'green', points: [1, 2, 3, 4] }, line(1, 2, 3), line(1), line(1, 2, Number.NaN, 4), null] })).toEqual({ columns: 36, strokes: [good] });
    for (const nothing of [null, 5, {}, { columns: 36 }, { columns: 36, strokes: [] }, { columns: 0, strokes: [good] }]) expect(asDrawing(nothing)).toBeNull();
    expect([bottomOf([]), bottomOf([good, line(0, 50, 5, 20)])]).toEqual([0, 50]);
  });
});

describe('a drawing next to words', () => {
  /** Every line is one row. */
  const layout = (...lines: string[]): Layout => ({ lines, tops: [...lines, ''].map((_, i) => i * LINE) });
  const shift = (strokes: Stroke[], from: Layout, to: Layout) => makeWay(strokes, from, to).map((stroke, i) => Math.round(boxOf(stroke).top - boxOf(strokes[i]!).top));

  it('stays where it is as long as there is room', () => {
    const picture = [circle(100, 200, 50)];
    expect(makeWay(picture, layout('Ana'), layout('Ana', 'Ben'))).toBe(picture);
    expect(makeWay(picture, layout('Ana', 'Ben'), layout('Ana'))).toBe(picture);
    expect(makeWay(picture, layout('Ana'), layout('Anna'))).toBe(picture);
  });

  it('makes way in one piece when the text reaches it', () => {
    // A table with three people around it, and something else far below.
    const picture = [circle(100, 160, 50), circle(100, 110, 8), circle(150, 160, 8), circle(100, 210, 8), line(10, 400, 200, 400, 200, 420)];
    const full = layout('1', '2', '3', '4');
    expect(shift(picture, full, layout('1', '2', '3', '4', '5'))).toEqual([24, 24, 24, 24, 24]);
    expect(shift(picture, full, layout('1', '2', '3', '4', '5', '6', '7'))).toEqual([72, 72, 72, 72, 72]);
  });

  it('leaves room for the first word on an empty page', () => {
    expect(shift([circle(100, 60, 50)], layout(''), layout('A'))).toEqual([24]);
  });

  it('stays where it is while somebody writes below it, next to it or in it', () => {
    const picture = [circle(100, 160, 50)];
    const below = layout('Ana', '', '', '', '', '', '', '', '', '');
    expect(makeWay(picture, below, layout(...below.lines.slice(0, -1), 'x'))).toBe(picture);
    // The text is already level with it.
    const level = layout('1', '2', '3', '4', '5', '6');
    expect(makeWay(picture, level, layout(...level.lines, '7'))).toBe(picture);
  });

  it('goes with the words it belongs to', () => {
    const text = layout('Ana: Chef', 'Ben: Imp', 'Cem: Monk');
    const around = circle(20, 2.5 * LINE, 16);
    const under = line(0, LINE - 1, 40, LINE + 1);
    expect(shift([around, under], text, layout('Ana: Chef', 'and more', 'Ben: Imp', 'Cem: Monk'))).toEqual([24, 0]);
    expect(shift([around, under], text, layout('Title', 'Ana: Chef', 'Ben: Imp', 'Cem: Monk'))).toEqual([24, 24]);
    expect(shift([around, under], text, layout('Ana: Chef', 'Cem: Monk'))).toEqual([-24, 0]);
  });

  it('also moves when a line gets too long for one row', () => {
    const before = { lines: ['Ana: Chef', 'Ben'], tops: [0, 24, 48] };
    const longer = { lines: ['Ana: Chef, and says that nobody', 'Ben'], tops: [0, 48, 72] };
    expect(shift([circle(20, 36, 16)], before, longer)).toEqual([24]);
  });
});

describe('what a phone keeps', () => {
  const drawing = { columns: 36, strokes: [line(1, 2, 3, 4)] };
  const open = async (saved?: Record<string, string>) => {
    const items = browser(saved);
    vi.resetModules();
    return { items, ...(await import('../../src/features/notepad/notes')) };
  };
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is every letter and every line, until somebody clears it', async () => {
    const first = await open();
    expect(first.notesStore.get()).toEqual({ text: '', drawing: null, unsaved: false });
    first.setNotes({ text: 'Ana: Chef' });
    first.setNotes({ drawing });
    const second = await open(Object.fromEntries(first.items));
    expect(second.notesStore.get()).toEqual({ text: 'Ana: Chef', drawing, unsaved: false });
    second.setNotes({ text: '', drawing: null });
    expect((await open(Object.fromEntries(second.items))).notesStore.get()).toEqual({ text: '', drawing: null, unsaved: false });
  });

  it('follows another tab with the same notes', async () => {
    const tab = await open();
    tab.setNotes({ text: 'Ana', drawing });
    expect(tab.catchUpNotes()).toBe(false);
    tab.items.set('belfry.notes', '"Ana and Ben"');
    expect(tab.catchUpNotes()).toBe(true);
    expect(tab.notesStore.get()).toMatchObject({ text: 'Ana and Ben', drawing });
    tab.items.set('belfry.drawing', JSON.stringify({ columns: 0, strokes: [] }));
    expect(tab.catchUpNotes()).toBe(true);
    expect(tab.notesStore.get().drawing).toBeNull();
  });

  it('is not given up when the browser loses it or does not save it', async () => {
    const tab = await open();
    tab.setNotes({ text: 'Ana', drawing });
    tab.items.clear();
    expect(tab.catchUpNotes()).toBe(false);
    expect(tab.notesStore.get()).toMatchObject({ text: 'Ana', drawing });

    const { setItem } = localStorage;
    let full = true;
    localStorage.setItem = (key, value) => {
      if (full) throw new Error('Full');
      setItem(key, value);
    };
    tab.setNotes({ text: 'Ana and Ben' });
    expect(tab.notesStore.get()).toMatchObject({ text: 'Ana and Ben', unsaved: true });
    tab.items.set('belfry.notes', '"Old"');
    expect(tab.catchUpNotes()).toBe(false);
    // Once there is room again, everything is saved that was not.
    full = false;
    tab.setNotes({ drawing: null });
    expect(tab.notesStore.get()).toMatchObject({ text: 'Ana and Ben', unsaved: false });
    expect(tab.items.get('belfry.notes')).toBe('"Ana and Ben"');
  });

  it('survives whatever else may be stored there', async () => {
    const tab = await open({ 'belfry.notes': '{"a":1}', 'belfry.drawing': 'nonsense' });
    expect(tab.notesStore.get()).toEqual({ text: '', drawing: null, unsaved: false });
  });
});
