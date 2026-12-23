import type { CSSProperties } from 'react';
import type { ShowCard } from '../game/cards';
import { TEAM_LABEL, isEvilTeam, roleOf } from '../game/roles';
import type { RoleId, Team } from '../game/types';
import { Icon, RoleIcon } from './Icon';
import { SeatRing } from './SeatRing';

/** What a card needs to know about the table. Works from the phone's game or the public screen's picture. */
export interface CardSeat {
  id: string;
  name: string;
  empty: boolean;
  dead: boolean;
  role?: RoleId | null;
  believes?: RoleId | null;
  tokens?: string[];
}

interface Props {
  card: ShowCard;
  seats: readonly CardSeat[];
  place: (index: number, count: number) => number;
  /** Lets the player tap their choice. Without it they point, and the card shows who the storyteller has picked for them. */
  onPick?: (id: string) => void;
  picked?: readonly string[];
  /** Names on the ring scale up on a television. */
  large?: boolean;
}

function Names({ seats, ids, join, team }: { seats: readonly CardSeat[]; ids: readonly string[]; join: string; team?: Team | undefined }) {
  return (
    <>
      {ids.map((id, i) => (
        <span key={id}>
          {i > 0 && <i>{join}</i>}
          <em className={team && 'tint'} data-team={team}>
            {nameOf(seats, id)}
          </em>
        </span>
      ))}
    </>
  );
}

const nameOf = (seats: readonly CardSeat[], id: string): string => {
  const index = seats.findIndex((s) => s.id === id);
  return seats[index]?.name.trim() || `Seat ${index + 1}`;
};

/** The dark card itself. Outlines on black only: no filled areas that would light up a face or a room. */
export function PlayerCard({ card, seats, place, onPick, picked = [], large }: Props) {
  const map = (marked: readonly string[], { blocked = [], pickable = false, team }: { blocked?: readonly string[]; pickable?: boolean; team?: Team | undefined } = {}) => (
    <div className="card__map">
      <SeatRing
        seats={seats}
        place={place}
        max={large ? 150 : 84}
        min={large ? 60 : 38}
        squareness={2.3}
        {...(large ? { aspect: (w: number, h: number) => (w > h * 1.2 ? 1.36 : 0.96) } : {})}
        ray={(seat) => (marked.includes(seat.id) ? 'lit' : '')}
        render={(seat) => {
          const name = nameOf(seats, seat.id);
          const className = 'spot';
          const on = marked.includes(seat.id);
          const state = {
            'data-empty': seat.empty ? '' : undefined,
            'data-dead': seat.dead ? '' : undefined,
            'data-marked': on ? '' : undefined,
            'data-team': on ? team : undefined,
          };
          return pickable && !seat.empty ? (
            <button type="button" className={className} {...state} disabled={blocked.includes(seat.id)} aria-pressed={on} onClick={() => onPick?.(seat.id)}>
              <span>{name}</span>
            </button>
          ) : (
            <span className={className} {...state}>
              {seat.empty ? <Icon name="chair" label="Empty chair" /> : <span>{name}</span>}
            </span>
          );
        }}
      />
    </div>
  );

  switch (card.kind) {
    case 'text':
      return (
        <div className="card card--text">
          <p className="display card__huge">{card.lead}</p>
          {card.note && <p className="card__note">{card.note}</p>}
        </div>
      );
    case 'role': {
      const role = roleOf(card.role);
      return (
        <div className="card">
          <p className="caps card__lead">{card.lead}</p>
          <RoleIcon role={card.role} className="card__icon" line={2.6} tint />
          <p className="display card__name tint" data-team={role.team} style={fitName(role.name)}>
            {role.name}
          </p>
          {card.own && <Side role={card.role} />}
          <p className="card__note">{card.note ?? role.ability}</p>
        </div>
      );
    }
    case 'roles':
      return (
        <div className="card">
          <p className="caps card__lead">{card.lead}</p>
          <ul className="card__roles">
            {card.roles.map((id) => (
              <li key={id}>
                <RoleIcon role={id} line={3} tint />
                <span className="caps">{roleOf(id).name}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case 'seats':
      return (
        <div className="card card--map" data-team={card.team}>
          <div className="card__head">
            <p className="caps card__lead">{card.lead}</p>
            {card.role && (
              <p className="card__role tint" data-team={roleOf(card.role).team}>
                <RoleIcon role={card.role} line={3.2} />
                <span className="display">{roleOf(card.role).name}</span>
              </p>
            )}
            <p className="caps card__names">
              <Names seats={seats} ids={card.seats} join={card.role ? ' or ' : ', '} team={card.team} />
            </p>
          </div>
          {map(card.seats, { team: card.team })}
        </div>
      );
    case 'number':
      return (
        <div className="card">
          <p className="numeral card__number">{card.n}</p>
          <p className="caps card__lead">{card.note}</p>
        </div>
      );
    case 'yesno':
      return (
        <div className="card">
          {card.seats && card.seats.length > 0 && (
            <p className="caps card__names">
              <Names seats={seats} ids={card.seats} join=" + " />
            </p>
          )}
          <Icon name={card.yes ? 'check' : 'close'} className="card__icon" line={2.6} />
          <p className="display card__huge">{card.yes ? 'Yes' : 'No'}</p>
          <p className="caps card__lead">{card.note}</p>
        </div>
      );
    case 'choose': {
      if (onPick)
        return (
          <div className="card card--map">
            <div className="card__head">
              <p className="caps card__names">{card.lead}</p>
            </div>
            {map(picked, { blocked: card.blocked, pickable: true })}
          </div>
        );
      const chosen = card.picked ?? [];
      const complete = chosen.length >= card.count;
      return (
        // Always two lines at the top, so the ring stays put while names come and go.
        <div className="card card--map" data-complete={complete ? '' : undefined}>
          <div className="card__head">
            <p className="caps card__lead">{complete ? 'Is this right?' : card.lead}</p>
            <p className="caps card__names" aria-live="polite">
              {chosen.length === 0 ? (
                <i>Point at {card.count === 2 ? 'them' : 'someone'}</i>
              ) : (
                <>
                  <Names seats={seats} ids={chosen} join=" + " />
                  {!complete && <i> + …</i>}
                </>
              )}
            </p>
          </div>
          {map(chosen, { blocked: card.blocked })}
        </div>
      );
    }
    case 'grimoire':
      return (
        <div className="card card--map card--grimoire">
          <div className="card__map">
            <SeatRing
              seats={seats}
              place={place}
              labels={{ height: large ? 56 : 36, width: large ? 150 : 68 }}
              max={large ? 120 : 70}
              min={26}
              squareness={2.6}
              render={(seat) => <GrimoireSpot seat={seat} name={nameOf(seats, seat.id)} />}
            />
          </div>
        </div>
      );
  }
}

/** Smaller type for long words, so that even the Washerwoman fits across a phone. */
export const fitName = (name: string): CSSProperties => ({ '--fit': Math.min(1, 9 / Math.max(...name.split(' ').map((word) => word.length))) }) as CSSProperties;

/** Which kind of character it is and whose side that puts you on. New players cannot tell from the name. */
export function Side({ role }: { role: RoleId }) {
  const { team } = roleOf(role);
  return (
    <p className="caps side">
      {team === 'demon' ? 'The Demon' : TEAM_LABEL[team].one}, <em>you are {isEvilTeam(team) ? 'evil' : 'good'}</em>
    </p>
  );
}

/** A seat with its character showing, for the Spy and for the end of the game. */
export function GrimoireSpot({ seat, name }: { seat: CardSeat; name: string }) {
  if (seat.empty)
    return (
      <span className="spot" data-empty="">
        <Icon name="chair" label="Empty chair" />
      </span>
    );
  const role = seat.role ? roleOf(seat.role) : null;
  return (
    <span className="reveal" data-dead={seat.dead ? '' : undefined} data-team={role?.team}>
      <span className="reveal__oval">{role && <RoleIcon role={role.id} line={4} />}</span>
      <span className="reveal__name" style={{ '--n': name.length } as CSSProperties}>
        {name}
      </span>
      <small>
        {role?.name}
        {seat.believes && ` (${roleOf(seat.believes).name})`}
        {seat.tokens && seat.tokens.length > 0 && <b> · {seat.tokens.join(', ')}</b>}
      </small>
    </span>
  );
}
