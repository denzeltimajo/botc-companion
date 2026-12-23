import { useState } from 'react';
import { createPortal } from 'react-dom';
import { act, useGame } from '../../app/store';
import { useHeld } from '../../app/hooks';
import { markTold } from '../../game/game';
import { roleOf } from '../../game/roles';
import { players, seatName } from '../../game/seating';
import { Cta, IconButton } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { Side, fitName } from '../../ui/PlayerCard';

/** Hands the phone round the table. Each player holds a button to see their own character, and nothing shows without it. */
export const PassAround = ({ onClose }: { onClose: () => void }) => createPortal(<Round onClose={onClose} />, document.body);

function Round({ onClose }: { onClose: () => void }) {
  const game = useGame((g) => g);
  const queue = players(game).filter((s) => s.role !== null);
  const [at, setAt] = useState(0);
  const [seen, setSeen] = useState(false);
  const { held, props } = useHeld();
  const seat = queue[at];
  if (held && !seen) setSeen(true);

  if (!seat)
    return (
      <div className="overlay pass">
        <p className="display pass__name">All dealt</p>
        <p className="caps">
          Give the phone back to <em>the storyteller</em>
        </p>
        <Cta icon="check" onClick={onClose}>
          Done
        </Cta>
      </div>
    );

  // A Drunk is shown the character they will believe in.
  const role = roleOf(seat.role === 'drunk' ? (seat.believes ?? 'drunk') : seat.role!);
  return (
    <div className="overlay pass">
      <header className="pass__top micro dim">
        <span>
          {at + 1} of {queue.length}
        </span>
        <IconButton icon="close" label="Stop passing the phone" onClick={onClose} />
      </header>
      {held ? (
        <div className="pass__role" aria-live="assertive" data-team={role.team}>
          <RoleIcon role={role.id} line={2.6} className="tint" />
          <p className="display tint" style={fitName(role.name)}>
            {role.name}
          </p>
          <Side role={role.id} />
          <p>{role.ability}</p>
        </div>
      ) : (
        <div className="pass__role">
          <p className="caps">
            Pass <em>to</em>
          </p>
          <p className="display pass__name">{seatName(game, seat.id)}</p>
          <p className="dim">Shield the screen, then hold the button.</p>
        </div>
      )}
      <button type="button" className="pass__hold" {...props}>
        <Icon name={held ? 'reveal' : 'eye-closed'} line={3.6} />
        <span className="micro">{held ? 'Let go to hide' : 'Hold to see your character'}</span>
      </button>
      <Cta
        quiet
        disabled={!seen || held}
        onClick={() => {
          act(null, (g) => markTold(g, seat.id));
          setAt(at + 1);
          setSeen(false);
        }}
      >
        {at + 1 < queue.length ? (
          <>
            Pass to <em>{seatName(game, queue[at + 1]!.id)}</em>
          </>
        ) : (
          'Finish'
        )}
      </Cta>
    </div>
  );
}
