import { useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { currentCard, setSettings, showingStore, useGame, useSettings, type Showing } from '../../app/store';
import type { ShowCard } from '../../game/cards';
import { currentStep } from '../../game/game';
import { seatName } from '../../game/seating';
import { HoldButton } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { PlayerCard, type CardSeat } from '../../ui/PlayerCard';
import type { Game } from '../../game/types';
import { tokenLabel } from '../../game/effects';
import { closeCard, editAnswer, stopShowing } from './session';

/** Seats as a card may show them. Characters are only included for the Spy's look at the Grimoire. */
export const cardSeats = (game: Game, withRoles: boolean): CardSeat[] =>
  game.seats.map((s) => ({
    id: s.id,
    name: s.name,
    empty: s.kind === 'empty',
    dead: !s.alive,
    ...(withRoles ? { role: s.role, believes: s.believes, tokens: s.tokens.map(tokenLabel) } : {}),
  }));

/** The dark screen a woken player looks at, on the storyteller's own phone. */
export function ShowOverlay() {
  const showing = showingStore.use((s) => s);
  const glow = useSettings((s) => s.glow);
  const card = currentCard(showing);
  if (!showing || showing.on !== 'phone' || !card) return null;

  return createPortal(
    <div className="overlay show" role="dialog" aria-modal="true" aria-label="Card for a player" style={{ '--glow': glow } as CSSProperties}>
      {/* A new card never starts with anything left over from the last one, not even for a frame. */}
      <OpenCard key={`${showing.id}/${showing.index}`} showing={showing} card={card} />
    </div>,
    document.body,
  );
}

function OpenCard({ showing, card }: { showing: Showing; card: ShowCard }) {
  const game = useGame((g) => g);
  const glow = useSettings((s) => s.glow);
  const turn = useSettings((s) => s.turn);
  // Carries on from any seat the storyteller has already tapped.
  const [picked, setPicked] = useState<string[]>(card.kind === 'choose' ? (card.picked ?? []) : []);
  const [locked, setLocked] = useState(false);

  const more = showing.index < showing.cards.length - 1;
  const confirm = () => {
    // Only the step that asked may be changed. A stray card never touches the game.
    if (showing.step && game.stage === 'night') {
      const step = currentStep(game);
      if (step.key === showing.step && !game.night.done.includes(step.key)) editAnswer(step, { targets: picked }, true, `Choose ${picked.map((id) => seatName(game, id)).join(' and ')}`);
    }
    setLocked(true);
  };

  return (
    <>
      <div className="show__card">
        {locked ? (
          <div className="card card--text">
            <p className="display card__huge">Thank you</p>
            <p className="caps card__lead">Give the phone back</p>
          </div>
        ) : (
          <PlayerCard
            card={card}
            seats={cardSeats(game, card.kind === 'grimoire')}
            place={(i, n) => i / n + turn}
            picked={picked}
            {...(card.kind === 'choose'
              ? {
                  onPick: (id: string) => setPicked((old) => (old.includes(id) ? old.filter((p) => p !== id) : [...old, id].slice(-card.count))),
                }
              : {})}
          />
        )}
      </div>
      {card.kind === 'choose' && !locked && (
        <button type="button" className="show__confirm caps" disabled={picked.length < card.count} onClick={confirm}>
          {picked.length < card.count ? (card.count === 2 ? `${picked.length} of 2` : 'Tap a name') : <>Choose <em>{picked.map((id) => seatName(game, id)).join(' + ')}</em></>}
        </button>
      )}
      <footer className="show__foot">
        <label className="show__glow">
          <Icon name="sun" />
          <input type="range" min={0.2} max={1} step={0.05} value={glow} aria-label="Brightness" onChange={(e) => setSettings({ glow: Number(e.target.value) })} />
        </label>
        {more ? (
          <button type="button" className="show__next micro" onClick={() => showingStore.set({ ...showing, index: showing.index + 1 })}>
            Next {showing.index + 1}/{showing.cards.length} <Icon name="arrow" />
          </button>
        ) : (
          <HoldButton onDone={closeCard} ms={600}>
            Storyteller: hold to close
          </HoldButton>
        )}
      </footer>
    </>
  );
}

/** While a card is on the public screen, the phone keeps a small remote for it. */
export function ScreenRemote() {
  const showing = showingStore.use((s) => s);
  if (!showing || showing.on !== 'screen') return null;
  const more = showing.index < showing.cards.length - 1;
  return (
    <div className="remote" role="status">
      <span className="micro">
        <Icon name="screen" /> On the public screen {showing.cards.length > 1 && `${showing.index + 1}/${showing.cards.length}`}
      </span>
      {more && (
        <button type="button" className="pill micro" onClick={() => showingStore.set({ ...showing, index: showing.index + 1 })}>
          Next
        </button>
      )}
      <button type="button" className="pill micro" onClick={stopShowing}>
        Hide it
      </button>
    </div>
  );
}
