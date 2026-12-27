import type { WakeScene } from '../../game/lessons';
import { teamOf } from '../../game/roles';
import { seatName } from '../../game/seating';
import type { RoleId } from '../../game/types';
import { Icon, RoleIcon } from '../../ui/Icon';
import { PlayerCard } from '../../ui/PlayerCard';
import { SeatRing } from '../../ui/SeatRing';
import { cardSeats } from './ShowOverlay';

interface Props {
  scene: WakeScene;
  /** How the storyteller has turned the table on this phone. */
  turn: number;
  /** Everybody has gone back to sleep for good, so there is nobody left to choose. */
  over: boolean;
  onTap: (id: string) => void;
  /** The same for a character that somebody names. */
  onGuess: (role: RoleId) => void;
  /** A copy of the public screen for the storyteller to tap on. Otherwise the player is looking at this very phone. */
  mirror: boolean;
}

/** A practice night on the storyteller's phone. The public screen shows the same night with its own, real screens. */
export function WakeView({ scene, turn, over, onTap, onGuess, mirror }: Props) {
  const { game, card, actor, role } = scene;
  const place = (i: number, n: number) => i / n + turn;

  if (!card)
    return (
      <div className="wake wake--asleep" data-theme="night">
        <SeatRing
          seats={game.seats}
          place={place}
          max={84}
          min={38}
          clearCentre
          render={(seat) => {
            if (seat.kind === 'empty') return null;
            const mine = seat.id === actor && !over;
            return (
              <button type="button" className="spot" data-dead={seat.shownDead ? '' : undefined} data-team={mine ? teamOf(role) : undefined} aria-pressed={mine} disabled={over} onClick={() => onTap(seat.id)}>
                {mine && <RoleIcon role={role} line={5} />}
                <span>{seatName(game, seat.id)}</span>
              </button>
            );
          }}
        >
          <div className="wake__hub">
            <Icon name="moon" line={3} />
            <p className="display">
              Close <br />
              your eyes
            </p>
            <p className="caps">
              Night <em>{game.cycle}</em>
            </p>
          </div>
        </SeatRing>
      </div>
    );

  return (
    <div className="wake" data-theme="night">
      <PlayerCard card={card} seats={cardSeats(game, card.kind === 'grimoire')} place={place} mirror={mirror} {...(card.kind === 'choose' ? { onPick: onTap, picked: card.picked ?? [] } : card.kind === 'guess' ? { onGuess, guess: card.picked ?? null } : {})} />
    </div>
  );
}
