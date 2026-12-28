import { useCallback, useRef, useState } from 'react';
import { act, gameStore, replaceGame, setSettings, useGame, useSettings } from '../../app/store';
import { MAX_SEATS, addNames, addSeat, createGame, moveSeat, rematch, removeSeat, setSeatKind, shuffleSeats } from '../../game/game';
import { secureRng } from '../../game/random';
import { seatById } from '../../game/seating';
import { MAX_PLAYERS, MIN_PLAYERS } from '../../game/setup';
import type { Seat } from '../../game/types';
import { Cta, HoldButton, IconButton, Pill } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { SeatRing } from '../../ui/SeatRing';
import { PageTitle } from './PageTitle';
import { tabStore } from './session';
import { openHosting, openTutorials } from './Tutorials';

const ROW = 56;

export function PlayersPage() {
  const seats = useGame((g) => g.seats);
  const stage = useGame((g) => g.stage);
  const turn = useSettings((s) => s.turn);
  const toured = useSettings((s) => s.toured);
  const [draft, setDraft] = useState('');
  const count = seats.filter((s) => s.kind === 'player').length;
  const gaps = seats.length - count;
  const full = seats.length >= MAX_SEATS;

  const add = (kind: Seat['kind']) =>
    act(kind === 'player' ? 'Add player' : 'Add gap', (g) => {
      if (kind === 'player' && draft.trim()) addNames(g, draft);
      else addSeat(g, kind);
      if (kind === 'player') setDraft('');
    });

  const drag = useRowDrag(seats.map((s) => s.id), (id, to) => act('Move seat', (g) => moveSeat(g, id, to)));

  return (
    <div className="page grain">
      <PageTitle lines={['Take', 'your seats']} note={`${count} ${count === 1 ? 'player' : 'players'}${gaps ? ` · ${gaps} ${gaps === 1 ? 'gap' : 'gaps'}` : ''}`}>
        <Pill icon="slides" onClick={openTutorials}>
          Tutorials
        </Pill>
      </PageTitle>

      {seats.length === 0 && !toured && (
        <section className="offer" aria-label="First time?">
          <button type="button" className="deck" onClick={openHosting}>
            <Icon name="bell" line={3.6} />
            <span>
              <span className="caps">First time as storyteller?</span>
              <small>Eight short slides, and a practice game if you like</small>
            </span>
            <Icon name="arrow" />
          </button>
          <button type="button" className="aside" onClick={() => setSettings({ toured: true })}>
            <span>I know how it works</span>
          </button>
        </section>
      )}

      {seats.length > 0 && (
        <section className="arrange" aria-label="Seating plan">
          <SeatRing
            seats={seats}
            place={(i, n) => i / n + turn}
            max={92}
            min={36}
            onMove={(id, to) => act('Move seat', (g) => moveSeat(g, id, to))}
            ray={() => ''}
            render={(seat, i) => (
              <span className="spot" data-empty={seat.kind === 'empty' ? '' : undefined}>
                {seat.kind === 'empty' ? <Icon name="gap" label="Gap" /> : <span>{seat.name.trim() || i + 1}</span>}
              </span>
            )}
          >
            <p className="micro dim arrange__hint">
              Drag anyone
              <br />
              around the table
            </p>
          </SeatRing>
        </section>
      )}

      <form
        className="add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!full) add('player');
        }}
      >
        <label className="sr-only" htmlFor="add-name">
          Player name
        </label>
        <input
          id="add-name"
          className="field"
          placeholder={seats.length === 0 ? 'First player’s name' : 'Next player’s name'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onPaste={(e) => {
            // A pasted list becomes one player per line.
            const text = e.clipboardData.getData('text');
            if (!/[\n,;]/.test(text)) return;
            e.preventDefault();
            act('Add players', (g) => void addNames(g, text));
          }}
          enterKeyHint="next"
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          maxLength={400}
          disabled={full}
        />
        <button type="submit" className="icon-button" aria-label="Add player" disabled={full}>
          <Icon name="plus" />
        </button>
      </form>
      <div className="actions">
        <Pill icon="gap" onClick={() => add('empty')} disabled={full}>
          Add a gap
        </Pill>
        <Pill icon="dice" onClick={() => act('Shuffle seats', (g) => shuffleSeats(g, secureRng))} disabled={count < 3}>
          Shuffle seats
        </Pill>
      </div>

      <ol className="seats" style={{ height: seats.length * ROW }}>
        {seats.map((seat, i) => (
          <SeatRow key={seat.id} seat={seat} index={i} drag={drag} last={i === seats.length - 1} />
        ))}
      </ol>
      {seats.length > 0 && <p className="fine dim">Seats run clockwise, as seen from above. A gap is only space between two people: no ability counts it, the public screen leaves it blank, and shuffling leaves it where it is.</p>}

      {seats.length > 0 && (
        <section className="reset">
          <h2 className="micro dim">Start over</h2>
          {stage !== 'setup' && (
            <HoldButton
              onDone={() => {
                replaceGame(rematch(gameStore.get().game));
                tabStore.set('characters');
              }}
            >
              Hold for a new game, same seats
            </HoldButton>
          )}
          <HoldButton onDone={() => replaceGame(createGame())}>Hold to clear the table</HoldButton>
        </section>
      )}

      {stage === 'setup' && (
        <div className="page__next">
          <Cta onClick={() => tabStore.set('characters')} disabled={count < MIN_PLAYERS || count > MAX_PLAYERS}>
            {count < MIN_PLAYERS ? (
              <>{MIN_PLAYERS - count} more to start</>
            ) : count > MAX_PLAYERS ? (
              <>At most {MAX_PLAYERS} players</>
            ) : (
              <>
                Choose <em>characters</em>
              </>
            )}
          </Cta>
        </div>
      )}
    </div>
  );
}

function SeatRow({ seat, index, drag, last }: { seat: Seat; index: number; drag: RowDrag; last: boolean }) {
  const started = useGame((g) => g.stage !== 'setup');
  const empty = seat.kind === 'empty';
  const what = seat.name || (empty ? `the gap in place ${index + 1}` : `seat ${index + 1}`);
  return (
    <li className="seats__row" data-dragging={drag.active === seat.id ? '' : undefined} style={{ height: ROW, transform: `translateY(${drag.offset(seat.id, index)}px)` }}>
      <button
        type="button"
        className="seats__grip"
        aria-label={`Move ${what}. Use the arrow keys, or drag.`}
        {...drag.grip(seat.id, index)}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
          if (!step || (step < 0 && index === 0) || (step > 0 && last)) return;
          e.preventDefault();
          act('Move seat', (g) => moveSeat(g, seat.id, index + step));
        }}
      >
        <Icon name="grip" />
      </button>
      <span className="numeral seats__number">{index + 1}</span>
      {empty ? (
        <span className="seats__empty dim">Gap</span>
      ) : (
        <input
          className="seats__name"
          aria-label={`Name for seat ${index + 1}`}
          value={seat.name}
          placeholder={`Seat ${index + 1}`}
          maxLength={24}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            const name = e.target.value;
            act(null, (g) => {
              const target = seatById(g, seat.id);
              if (target) target.name = name;
            });
          }}
        />
      )}
      {!started && (
        <IconButton
          icon={empty ? 'players' : 'gap'}
          label={empty ? 'Seat a player here' : 'Turn this seat into a gap'}
          onClick={() => act(empty ? 'Seat a player' : 'Turn into a gap', (g) => setSeatKind(g, seat.id, empty ? 'player' : 'empty'))}
        />
      )}
      <IconButton icon="close" label={`Remove ${what}`} onClick={() => act('Remove seat', (g) => removeSeat(g, seat.id))} />
    </li>
  );
}

interface RowDrag {
  active: string | null;
  offset: (id: string, index: number) => number;
  grip: (id: string, index: number) => Pick<React.HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'>;
}

/** Drag a row by its handle. The others slide out of the way, and the order changes on release. */
function useRowDrag(ids: string[], onDrop: (id: string, to: number) => void): RowDrag {
  const [state, setState] = useState<{ id: string; from: number; dy: number } | null>(null);
  const startY = useRef(0);
  const total = ids.length;
  const target = state ? Math.max(0, Math.min(total - 1, Math.round(state.from + state.dy / ROW))) : -1;

  const offset = useCallback(
    (id: string, index: number) => {
      if (!state) return index * ROW;
      if (id === state.id) return state.from * ROW + state.dy;
      if (index > state.from && index <= target) return (index - 1) * ROW;
      if (index < state.from && index >= target) return (index + 1) * ROW;
      return index * ROW;
    },
    [state, target],
  );

  return {
    active: state?.id ?? null,
    offset,
    grip: (id, index) => ({
      onPointerDown: (e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        startY.current = e.clientY + scrollTopOf(e.currentTarget);
        setState({ id, from: index, dy: 0 });
      },
      onPointerMove: (e) => {
        if (state?.id !== id) return;
        nudgeScroll(e.currentTarget, e.clientY);
        setState({ ...state, dy: e.clientY + scrollTopOf(e.currentTarget) - startY.current });
      },
      onPointerUp: () => {
        if (state && target !== state.from) onDrop(state.id, target);
        setState(null);
      },
      onPointerCancel: () => setState(null),
    }),
  };
}

const scroller = (element: Element) => element.closest('.page');
const scrollTopOf = (element: Element): number => scroller(element)?.scrollTop ?? 0;

/** Scrolls the page while a row is held near its top or bottom edge. */
function nudgeScroll(element: Element, y: number): void {
  const page = scroller(element);
  if (!page) return;
  const box = page.getBoundingClientRect();
  if (y > box.bottom - 90) page.scrollTop += 9;
  else if (y < box.top + 70) page.scrollTop -= 9;
}
