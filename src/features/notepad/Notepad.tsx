import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { useMedia, useSizeOf } from '../../app/hooks';
import type { RoleId } from '../../game/types';
import type { GuideSize } from '../guide/useGuideSize';
import { HoldButton, IconButton, Pill, Segments } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { PENS, bottomOf, boxOf, makeWay, touches, type Drawing, type Layout } from './drawing';
import { Ink, type Tool } from './Ink';
import { catchUpNotes, notesStore, setNotes, type Notes } from './notes';
import { LINE, TOP, columnsFor, widthOf } from './page';
import { ending, namesIn, suggest, type Suggestion } from './suggest';

type Mode = 'type' | 'draw';

const MODES = [
  { value: 'type', name: 'Type', label: <><Icon name="keyboard" /> Type</> },
  { value: 'draw', name: 'Draw', label: <><Icon name="pencil" /> Draw</> },
] as const;

/** Where somebody was in their notes, for the next time they open them. */
let place: { scroll: number; caret: number } | null = null;

interface Props {
  /** What the notepad can finish: everybody at the table, as far as this phone knows them, and the characters of the guide. */
  players: readonly string[];
  roles: readonly RoleId[];
  /** Next to the guide instead of on top of it. */
  beside: boolean;
  /** How large everything in the guide is, for the one button that both of them have. */
  size: GuideSize;
  onClose: () => void;
}

/** One long page to write and draw on. */
export function Notepad({ players, roles, beside, size, onClose }: Props) {
  const { text, drawing, unsaved } = notesStore.use((notes) => notes);
  const [mode, setMode] = useState<Mode>('type');
  const [tool, setTool] = useState<Tool>('white');
  const [[start, end], setCaret] = useState<[number, number]>([text.length, text.length]);
  /** What the page looked like before each line that was drawn or erased. */
  const [past, setPast] = useState<Array<Drawing | null>>([]);
  /** What was there before somebody cleared the page. */
  const [cleared, setCleared] = useState<Pick<Notes, 'text' | 'drawing'> | null>(null);
  const box = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  /** The same text that nobody sees, because a text field does not tell where on the screen its lines are, or its caret. */
  const copy = useRef<HTMLDivElement>(null);
  const caret = useRef<HTMLElement>(null);
  const layout = useRef<Layout | null>(null);
  /** Where the last change came from, if it was this page: somebody's fingers, or a tap below a drawing. */
  const source = useRef<'typed' | 'filled' | null>(null);
  /** Right behind the space that came with a name. */
  const added = useRef(-1);
  const strokes = drawing?.strokes ?? [];
  const blank = text === '' && strokes.length === 0;
  const mouse = useMedia('(pointer: fine)');

  const { columns, scale, ruler, measure } = usePage(drawing?.columns ?? null, !mouse);

  // The lower edge of the page follows the text and the drawing, and there is always some space left below them.
  const depth = useMemo(() => bottomOf(strokes), [strokes]);

  /** Brings the line with the caret back into view, if it is not. */
  const reveal = () => {
    const [area, view] = [sheet.current, caret.current?.getBoundingClientRect()];
    if (!area || !view || document.activeElement !== field.current) return;
    const { top, bottom } = area.getBoundingClientRect();
    if (view.top < top + 4) area.scrollTop -= top + 4 - view.top;
    else if (view.bottom > bottom - LINE) area.scrollTop += view.bottom - (bottom - LINE);
  };
  useAboveKeyboard(box, field, reveal);
  useLayoutEffect(() => {
    if (start === end) reveal();
  }, [text, start, end]);

  // The text has moved, and the drawing goes with it. Notes that come from somewhere else are already as they should be.
  useLayoutEffect(() => {
    const rows = [...copy.current!.children] as HTMLElement[];
    const last = rows.at(-1)!;
    const before = layout.current;
    const after = { lines: text.split('\n'), tops: [...rows.map((row) => row.offsetTop - TOP), last.offsetTop + last.offsetHeight - TOP] };
    layout.current = after;
    const typed = source.current === 'typed';
    source.current = null;
    const now = notesStore.get().drawing;
    if (!before || !typed || !now) return;
    const moved = makeWay(now.strokes, before, after);
    if (moved === now.strokes) return;
    setNotes({ drawing: { ...now, strokes: moved } });
    setPast((all) => all.map((old) => old && { ...old, strokes: makeWay(old.strokes, before, after) }));
  }, [text, columns]);

  // Back to where they were. The keyboard only comes up by itself for an empty page: with notes on it, they may just want to read.
  useLayoutEffect(() => {
    catchUpNotes();
    const area = field.current!;
    const at = Math.min(place?.caret ?? Infinity, area.value.length);
    area.setSelectionRange(at, at);
    setCaret([at, at]);
    sheet.current!.scrollTop = place?.scroll ?? 0;
    const { text: written, drawing: drawn } = notesStore.get();
    if (matchMedia('(pointer: fine)').matches || (written === '' && !drawn)) area.focus({ preventScroll: true });
    else if (!place) caret.current?.scrollIntoView({ block: 'nearest' });
    return () => {
      place = { scroll: sheet.current?.scrollTop ?? 0, caret: area.selectionEnd };
    };
  }, []);

  // React only hears of it when a key or the mouse has moved the caret, and not of the handles that a phone puts around words.
  useEffect(() => {
    const area = field.current!;
    const look = () => {
      const { selectionStart: from, selectionEnd: to } = area;
      if (document.activeElement === area) setCaret((now) => (now[0] === from && now[1] === to ? now : [from, to]));
    };
    document.addEventListener('selectionchange', look, true);
    return () => document.removeEventListener('selectionchange', look, true);
  }, []);

  useEffect(() => {
    const look = () => {
      if (document.visibilityState === 'visible' && catchUpNotes()) setPast([]);
    };
    addEventListener('storage', look);
    document.addEventListener('visibilitychange', look);
    return () => {
      removeEventListener('storage', look);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);

  /** Puts words into the notes as if they had been typed, so that undoing them works as it does for everything else. */
  const put = (from: number, to: number, words: string) => {
    const area = field.current!;
    area.focus({ preventScroll: true });
    area.setSelectionRange(from, to);
    if (document.execCommand('insertText', false, words)) return;
    area.setRangeText(words, from, to, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const known = useMemo(() => ({ players: players.length > 0 ? players : namesIn(text, end, roles), roles }), [players, roles, text, end]);
  const ideas = useMemo(() => suggest(text, Math.min(start, text.length), Math.min(end, text.length), known), [text, start, end, known]);
  const typed = ideas[0] !== undefined && ideas[0].from < start;
  const accept = ({ name, from, to }: Suggestion) => {
    const area = field.current!;
    const rest = area.value.slice(to);
    const space = ending(rest);
    put(from, to, name + space);
    const now = area.selectionEnd;
    if (space) added.current = now;
    else if (/^[ \u00a0]/.test(rest)) area.setSelectionRange(now + 1, now + 1);
  };

  // A name comes with a space. If a colon is next, or a space, that one takes its place, as on the phone's own keyboard.
  useEffect(() => {
    const area = field.current!;
    const before = (e: InputEvent) => {
      const at = added.current;
      added.current = -1;
      if (at < 0 || !e.cancelable || e.inputType !== 'insertText' || area.selectionStart !== at || area.selectionEnd !== at) return;
      if (!/^[ .,:;!?)]$/.test(e.data ?? '')) return;
      e.preventDefault();
      if (e.data !== ' ') put(at - 1, at, e.data!);
    };
    area.addEventListener('beforeinput', before);
    return () => area.removeEventListener('beforeinput', before);
  }, []);

  /** The text ends above a drawing, and somebody taps below its end to go on there. The lines in between are missing so far. */
  const writeBelow = (y: number) => {
    const wanted = Math.floor(((y - page.current!.getBoundingClientRect().top) / scale - TOP) / LINE);
    const rows = layout.current!.tops.at(-1)! / LINE;
    const between = strokes.map(boxOf).some(({ top, bottom }) => top < (wanted + 1) * LINE && bottom > rows * LINE);
    if (wanted < rows || !between) return;
    source.current = 'filled';
    put(text.length, text.length, '\n'.repeat(wanted - rows + 1));
  };

  const change = (to: Mode) => {
    flushSync(() => setMode(to));
    if (to === 'type') field.current?.focus({ preventScroll: true });
    else field.current?.blur();
  };

  const draw = (next: Drawing | null, remember = true) => {
    if (remember) setPast((all) => [...all.slice(-99), drawing]);
    setNotes({ drawing: next });
  };
  /** From when the eraser went down until it goes up is one step. */
  const rubbed = useRef(false);
  const erase = (from: [number, number], to: [number, number], reach: number, begins: boolean) => {
    if (begins) rubbed.current = false;
    // Not what was there at the last picture, because an eraser is faster than that.
    const now = notesStore.get().drawing;
    const left = now?.strokes.filter((stroke) => !touches(stroke, ...from, ...to, reach)) ?? [];
    if (!now || left.length === now.strokes.length) return;
    if (!rubbed.current) setPast((all) => [...all.slice(-99), now]);
    rubbed.current = true;
    setNotes({ drawing: left.length > 0 ? { ...now, strokes: left } : null });
  };

  const clear = () => {
    setCleared({ text, drawing });
    setPast([]);
    setNotes({ text: '', drawing: null });
    setCaret([0, 0]);
    sheet.current!.scrollTop = 0;
    if (mouse) field.current?.focus({ preventScroll: true });
  };
  const restore = () => {
    setNotes(cleared!);
    setCleared(null);
  };

  return (
    <section
      ref={box}
      className="notepad"
      role="dialog"
      aria-modal={!beside}
      aria-label="Notepad"
      data-theme="night"
      data-size={size}
      data-beside={beside ? '' : undefined}
      data-mode={mode}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) onClose();
      }}
    >
      <header className="notepad__bar">
        <h2 className="caps">Notepad</h2>
        {/* A tap on Type brings the keyboard up, also if it only went away. */}
        <div onClick={(e) => mode === 'type' && e.target instanceof HTMLInputElement && field.current?.focus({ preventScroll: true })}>
          <Segments label="Type or draw" value={mode} options={MODES} onChange={change} />
        </div>
        {!blank && <HoldButton onDone={clear}>Hold to clear</HoldButton>}
        {blank && cleared && (
          <Pill icon="undo" onClick={restore}>
            Bring it back
          </Pill>
        )}
        {beside && <IconButton icon="close" label="Close the notepad" onClick={onClose} />}
      </header>
      {unsaved && (
        <p className="notepad__notice" role="status">
          This browser does not save your notes. They are gone once you close the page.
        </p>
      )}

      <div
        className="notepad__sheet"
        ref={(element) => {
          sheet.current = element;
          return measure(element);
        }}
      >
        <div
          ref={page}
          className="notepad__page"
          data-small={scale < 1 ? '' : undefined}
          style={{ '--columns': columns, '--scale': scale, '--depth': `${depth}px` } as CSSProperties}
        >
          <span ref={ruler} className="notepad__ruler" aria-hidden="true">
            {'0'.repeat(100)}
          </span>
          <Copy ref={copy} text={text} at={end} caret={caret} />
          <textarea
            ref={field}
            className="notepad__text"
            aria-label="Notes"
            value={text}
            placeholder={'Who claims what?\nYour notes stay on this device.'}
            readOnly={mode === 'draw'}
            tabIndex={mode === 'draw' ? -1 : 0}
            autoCapitalize="sentences"
            // A computer underlines every name it does not know. On a phone, the same setting would turn off its keyboard's own help.
            spellCheck={mouse ? false : undefined}
            onChange={(e) => {
              const { value, selectionStart, selectionEnd } = e.target;
              source.current ??= 'typed';
              setNotes({ text: value });
              setCaret([selectionStart, selectionEnd]);
              if (value !== '') setCleared(null);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Tab' || e.shiftKey || e.nativeEvent.isComposing || !typed) return;
              e.preventDefault();
              accept(ideas[0]!);
            }}
            onClick={(e) => strokes.length > 0 && writeBelow(e.clientY)}
          />
          <Ink
            strokes={strokes}
            tool={mode === 'draw' ? tool : null}
            scale={scale}
            onDraw={(stroke) => {
              setCleared(null);
              draw({ columns: drawing?.columns ?? columns, strokes: [...strokes, stroke] });
            }}
            onErase={erase}
            onScroll={(by) => void sheet.current?.scrollBy(0, by)}
          />
        </div>
        {mode === 'draw' && !mouse && strokes.length === 0 && <p className="notepad__hint micro">One finger draws, two fingers scroll</p>}
      </div>

      <div className="notepad__strip">
        {/* The button that opened it is still in the same place, and closes it again. There is none at the top of the screen, because
            an iPhone that has scanned a code puts one of its own there, and that one closes the whole guide. */}
        {!beside && (
          <button type="button" className="notepad__hide" aria-label="Close the notepad" title="Close the notepad" onClick={onClose}>
            <i>
              <Icon name="notepad" line={6} />
            </i>
          </button>
        )}
        {mode === 'type' ? (
          <Ideas ideas={ideas} tab={typed && mouse} onPick={accept} />
        ) : (
          <div className="notepad__tools" role="group" aria-label="Draw with">
            {PENS.map((pen) => (
              <button key={pen} type="button" className="icon-button icon-button--named" data-pen={pen} aria-pressed={tool === pen} onClick={() => setTool(pen)}>
                <i />
                <span>{pen}</span>
              </button>
            ))}
            <IconButton icon="eraser" label="Eraser" caption="Eraser" active={tool === 'eraser'} onClick={() => setTool('eraser')} />
            <IconButton
              icon="undo"
              label="Take back the last line"
              caption="Undo"
              disabled={past.length === 0}
              onClick={() => {
                draw(past.at(-1)!, false);
                setPast(past.slice(0, -1));
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}

/** The text as it is on the page, line by line, with a mark where the caret is. */
function Copy({ ref, text, at, caret }: { ref: RefObject<HTMLDivElement | null>; text: string; at: number; caret: RefObject<HTMLElement | null> }) {
  let begin = 0;
  return (
    <div ref={ref} className="notepad__text notepad__copy" aria-hidden="true">
      {text.split('\n').map((line, i) => {
        const here = at - begin;
        begin += line.length + 1;
        return (
          // The last character has no width. It is there for lines that are empty.
          <div key={i}>
            {here >= 0 && here <= line.length ? (
              <>
                {line.slice(0, here)}
                <i ref={caret} />
                {line.slice(here)}
              </>
            ) : (
              line
            )}
            {'\u200b'}
          </div>
        );
      })}
    </div>
  );
}

/** Names to tap, in one row right above the keyboard. */
function Ideas({ ideas, tab, onPick }: { ideas: readonly Suggestion[]; tab: boolean; onPick: (idea: Suggestion) => void }) {
  const row = useRef<HTMLUListElement>(null);
  const first = ideas[0];
  // Every new row begins with the best guess.
  useLayoutEffect(() => {
    row.current!.scrollLeft = 0;
  }, [first?.name, first?.role, ideas.length]);
  return (
    <ul
      ref={row}
      className="notepad__ideas"
      aria-label="Names to put in"
      // Most mice only have a wheel that goes up and down.
      onWheel={(e) => {
        if (e.deltaX === 0) row.current!.scrollLeft += e.deltaY;
      }}
    >
      {ideas.map((idea, i) => (
        <li key={`${idea.role ?? ''}/${idea.name}`}>
          {/* The keyboard goes away as soon as anything else is touched, unless that is prevented. */}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(idea)}>
            {idea.role && <RoleIcon role={idea.role} line={5} />}
            <span>{idea.name}</span>
            {tab && i === 0 && <kbd className="micro">Tab</kbd>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** How many letters go on a line of the page, and how much smaller it has to be shown to fit into the window. */
function usePage(drawn: number | null, touch: boolean) {
  const ruler = useRef<HTMLSpanElement>(null);
  const [letter, setLetter] = useState(9.6);
  const [measure, { width }] = useSizeOf<HTMLDivElement>();
  useLayoutEffect(() => {
    const wide = ruler.current!.offsetWidth / 100;
    if (wide > 0) setLetter(wide);
  }, [width]);
  const room = width || innerWidth;
  const columns = drawn ?? columnsFor(room, letter, touch, screen);
  return { ruler, measure, columns, scale: Math.min(1, room / widthOf(columns, letter)) };
}

/**
 * Phones slide their keyboard over the page, and only tell how much of the page can still be seen. The notepad fills just that,
 * so that the names are always right above the keyboard. While nobody is typing, the style sheet says where it goes, because
 * some iPhones go on talking about a keyboard that is long gone.
 */
function useAboveKeyboard(box: RefObject<HTMLElement | null>, field: RefObject<HTMLElement | null>, onChange: () => void) {
  const changed = useRef(onChange);
  changed.current = onChange;
  useLayoutEffect(() => {
    const view = window.visualViewport;
    const element = box.current;
    if (!view || !element) return;
    const fit = () => {
      // Somebody has zoomed in on something. That makes the visible part smaller as well.
      if (view.scale > 1.01) return;
      element.toggleAttribute('data-keyboard', document.activeElement === field.current && document.documentElement.clientHeight - view.height > 40);
      element.style.setProperty('--seen-top', `${view.offsetTop}px`);
      element.style.setProperty('--seen', `${view.height}px`);
      changed.current();
    };
    // A tap on a button takes the keyboard away before it counts as a tap. Until then, the button has to stay under the finger.
    let soon: ReturnType<typeof setTimeout> | undefined;
    const fitSoon = () => {
      clearTimeout(soon);
      soon = setTimeout(fit);
    };
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    element.addEventListener('focusin', fitSoon);
    element.addEventListener('focusout', fitSoon);
    return () => {
      clearTimeout(soon);
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
      element.removeEventListener('focusin', fitSoon);
      element.removeEventListener('focusout', fitSoon);
    };
  }, []);
}
