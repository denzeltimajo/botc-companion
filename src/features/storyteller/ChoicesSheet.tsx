import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { act, enabledRoles, gameStore, useGame } from '../../app/store';
import { isDemon } from '../../game/roles';
import { players } from '../../game/seating';
import { checkBag } from '../../game/setup';
import { Cta, IconButton, Pill } from '../../ui/Controls';
import { AssignSheet } from './AssignSheet';
import { Secrets } from './Secrets';

/**
 * The last thing before players find out who they are. Everything the rules leave to the storyteller is on one page, and nobody
 * can look before the button at the bottom says so. Only for the storyteller's eyes, so it shuts when the phone is put away.
 */
export function ChoicesSheet({ onClose }: { onClose: () => void }) {
  const game = useGame((g) => g);
  const [assigning, setAssigning] = useState(false);
  const opened = useRef(performance.now());
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const shut = () => {
      if (document.visibilityState === 'hidden') close.current();
    };
    document.addEventListener('visibilitychange', shut);
    return () => document.removeEventListener('visibilitychange', shut);
  }, []);

  /** This page appears right under the finger that has opened it, and some fingers tap twice. */
  const tooSoon = (wait: number) => performance.now() - opened.current < wait;
  const letLook = () => {
    if (tooSoon(500)) return;
    act('Let everyone look', (g) => void (g.mayLook = true));
    onClose();
  };

  return createPortal(
    <div
      className="overlay choices"
      role="dialog"
      aria-modal="true"
      aria-label="Your choices"
      onClickCapture={(e) => {
        if (!tooSoon(320)) return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <header>
        <h2 className="display">Your choices</h2>
        <p className="micro dim">
          <span role="status">{game.mayLook ? 'Players can look now' : 'Nobody can look yet'}</span> · Tap to change
        </p>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </header>
      <div className="choices__list">
        <Secrets />
        <div className="secret">
          <Pill icon="players" onClick={() => setAssigning(true)}>
            Who gets what
          </Pill>
          {checkBag(players(game).length, game.bag, enabledRoles()).issues.map((issue) => (
            <p key={issue} className="fine dim">
              {issue}
            </p>
          ))}
        </div>
      </div>
      <footer>
        {game.mayLook ? (
          <>
            <Pill icon="eye-closed" onClick={() => act('Stop everyone from looking', (g) => void (g.mayLook = false))}>
              Stop them from looking
            </Pill>
            <Cta icon="check" onClick={onClose}>
              Done
            </Cta>
          </>
        ) : (
          <Cta icon="eye" onClick={letLook}>
            Let everyone <em>look</em>
          </Cta>
        )}
      </footer>
      {assigning && (
        <AssignSheet
          unlocked
          onClose={() => {
            setAssigning(false);
            // With somebody left out, or without a Demon, this is not the time to let anyone look. The grimoire says what is missing.
            const now = players(gameStore.get().game).map((s) => s.role);
            if (now.includes(null) || !now.some(isDemon)) onClose();
          }}
        />
      )}
    </div>,
    document.body,
  );
}
