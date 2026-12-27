import { useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { currentCard, setSettings, showingStore, useGame, useSettings, type Showing } from '../../app/store';
import type { ShowCard } from '../../game/cards';
import { currentStep } from '../../game/game';
import { alignmentOf, roleName } from '../../game/roles';
import { isAlive, seatName, sideOf } from '../../game/seating';
import { ignoreTaps, useReady } from '../../app/hooks';
import { HoldButton, SlideButton } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { PlayerCard, type CardSeat } from '../../ui/PlayerCard';
import type { Game, RoleId } from '../../game/types';
import { tokenLabel } from '../../game/effects';
import { closeCard, editAnswer, isQuestion, stopShowing } from './session';

/** Seats as a card may show them. Characters are only included for the Spy's look at the Grimoire. */
export const cardSeats = (game: Game, withRoles: boolean): CardSeat[] =>
  game.seats.map((s) => ({
    id: s.id,
    name: s.name,
    empty: s.kind === 'empty',
    // Only the Grimoire says who has died tonight. Nobody else may find out before the morning.
    dead: withRoles ? !isAlive(s) : s.shownDead,
    ...(withRoles ? { role: s.role, believes: s.believes, tokens: s.tokens.map(tokenLabel), turned: s.role && sideOf(s) !== alignmentOf(s.role) ? sideOf(s) : undefined } : {}),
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
  const [guess, setGuess] = useState<RoleId | null>(card.kind === 'guess' ? (card.picked ?? null) : null);
  const [locked, setLocked] = useState(false);

  const more = showing.index < showing.cards.length - 1;
  const asks = isQuestion(card);
  const ready = card.kind === 'choose' ? picked.length >= card.count : guess !== null;
  /** `pass` is for a shake of the head. */
  const confirm = (pass: boolean) => {
    // Only the step that asked may be changed. A stray card never touches the game.
    if (showing.step && game.stage === 'night') {
      const step = currentStep(game);
      if (step.key === showing.step && !game.night.done.includes(step.key)) {
        if (pass) editAnswer(step, { targets: [], role: null, pass: true }, true, 'Nobody tonight');
        else if (card.kind === 'choose') editAnswer(step, { targets: picked, pass: false }, true, `Choose ${picked.map((id) => seatName(game, id)).join(' and ')}`);
        else if (guess) editAnswer(step, { role: guess, pass: false }, true, `Choose the ${roleName(guess)}`);
      }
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
              : card.kind === 'guess'
                ? { onGuess: setGuess, guess }
                : {})}
          />
        )}
      </div>
      {asks && !locked && (
        <div className="show__choice">
          <button type="button" className="show__confirm caps" disabled={!ready} onClick={() => confirm(false)}>
            {!ready ? (
              card.kind === 'guess' ? (
                'Tap a character'
              ) : card.kind === 'choose' && card.count > 1 ? (
                `${picked.length} of ${card.count}`
              ) : (
                'Tap a name'
              )
            ) : (
              <>
                Choose <em>{card.kind === 'guess' ? roleName(guess!) : picked.map((id) => seatName(game, id)).join(' + ')}</em>
              </>
            )}
          </button>
          {(card.kind === 'choose' || card.kind === 'guess') && card.optional && (
            <button type="button" className="show__pass caps" onClick={() => confirm(true)}>
              Not tonight
            </button>
          )}
        </div>
      )}
      <footer className="show__foot">
        <label className="show__glow">
          <Icon name="sun" />
          <input type="range" min={0.2} max={1} step={0.05} value={glow} aria-label="Brightness" onChange={(e) => setSettings({ glow: Number(e.target.value) })} />
        </label>
        {more && !asks ? (
          <button type="button" className="show__next micro" onClick={() => showingStore.set({ ...showing, index: showing.index + 1 })}>
            Next {showing.index + 1}/{showing.cards.length} <Icon name="arrow" />
          </button>
        ) : (
          <Close />
        )}
      </footer>
    </>
  );
}

/** The way out of a card. It says whom it is for: behind it is the Grimoire, and a player may still be holding the phone. */
function Close() {
  const by = useSettings((s) => s.closeBy);
  // It turns up where “Show” or “Next” has just been tapped.
  const ready = useReady(500);
  if (by === 'hold')
    return (
      <HoldButton onDone={closeCard} ms={600}>
        Storyteller: hold to close
      </HoldButton>
    );
  if (by === 'tap')
    return (
      <button
        type="button"
        className="show__tap micro"
        onClick={() => {
          if (!ready) return;
          ignoreTaps(350);
          closeCard();
        }}
      >
        Storyteller: tap to close <Icon name="close" />
      </button>
    );
  return (
    <SlideButton who="Storyteller" onDone={closeCard}>
      slide to close
    </SlideButton>
  );
}

/** While a card is on the public screen, the phone keeps a small remote for it. */
export function ScreenRemote() {
  const showing = showingStore.use((s) => s);
  if (!showing || showing.on !== 'screen') return null;
  // A question goes on by itself as soon as it has been answered.
  const several = showing.cards.length > 1 && showing.part !== 'question';
  const more = several && showing.index < showing.cards.length - 1;
  return (
    <div className="remote" role="status">
      <span className="micro">
        <Icon name="screen" /> On the public screen {several && `${showing.index + 1}/${showing.cards.length}`}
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
