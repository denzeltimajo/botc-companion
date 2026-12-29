import { useRef } from 'react';
import { ignoreLift } from '../../app/hooks';
import { signsAt } from '../../game/coach';
import { holds, isAlive, isMistaken, seatName } from '../../game/seating';
import type { Game, Seat } from '../../game/types';
import { Icon, RoleIcon } from '../../ui/Icon';
import type { RingLayout } from '../../ui/fitRing';
import { roleName, teamOf } from '../../game/roles';
import { MarkIcon, identity, markTitle } from './marks';

export interface TokenFlags {
  /** Awake right now. */
  awake?: boolean;
  /** Chosen, shown, nominated: whatever the current task is about. */
  target?: boolean;
  /** The vote hand is here. */
  current?: boolean;
  voted?: boolean;
  /** Dead, and this is their last vote. */
  spent?: boolean;
  /** Not available for the current choice. */
  muted?: boolean;
  /** Has used today's nomination. */
  nominated?: boolean;
  /** Has been nominated today. */
  accused?: boolean;
  /** About to die, if the day ended now. */
  doomed?: boolean;
  /** Before the first night: has seen their character. */
  ready?: boolean;
}

interface Props {
  game: Game;
  seat: Seat;
  revealed: boolean;
  flags: TokenFlags;
  layout: RingLayout;
  onTap: () => void;
  /** Long press opens the seat whatever the current task is. */
  onHold: () => void;
}

export function GrimoireToken({ game, seat, revealed, flags, layout, onTap, onHold }: Props) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useRef(false);
  const name = seatName(game, seat.id);

  if (seat.kind === 'empty')
    return (
      <span className="token" data-empty="">
        <span className="token__oval">
          <Icon name="gap" label="Gap" />
        </span>
      </span>
    );

  // By day only the announced state is shown, so an unannounced death cannot be read off the storyteller's phone.
  const dead = revealed ? !isAlive(seat) : seat.shownDead;
  const roomy = layout.labelHeight >= 20;
  // With characters showing, the oval belongs to them, and the mark is the one that everything chosen has.
  const skull = Boolean(flags.doomed) && !revealed;
  // A tiny oval has no room for a third thing. Whoever cannot nominate any more is grayed out anyway when it matters.
  const full = skull && layout.token < 44;
  const pointed = flags.nominated && !full;
  // Voters turn black, and this one is black already.
  const raised = skull && flags.voted && !flags.spent && !full;
  const target = flags.target || (flags.doomed && revealed);
  const marks = revealed ? signsAt(game, seat) : [];

  const cancel = () => clearTimeout(timer.current);
  return (
    <button
      type="button"
      className="token"
      data-revealed={revealed ? '' : undefined}
      data-team={revealed && seat.role ? teamOf(seat.role) : undefined}
      data-turned={revealed && seat.turned ? seat.turned : undefined}
      data-dead={dead ? '' : undefined}
      data-awake={flags.awake ? '' : undefined}
      data-target={target ? '' : undefined}
      data-doomed={skull ? '' : undefined}
      data-current={flags.current ? '' : undefined}
      data-voted={flags.voted ? '' : undefined}
      data-muted={flags.muted ? '' : undefined}
      aria-pressed={target ? true : undefined}
      aria-label={[name, revealed ? identity(seat) : null, dead ? 'dead' : null, flags.doomed ? 'about to die' : null, flags.spent ? 'last vote used' : flags.voted ? 'voted' : null].filter(Boolean).join(', ')}
      onPointerDown={() => {
        held.current = false;
        timer.current = setTimeout(() => {
          held.current = true;
          navigator.vibrate?.(12);
          ignoreLift();
          onHold();
        }, 480);
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (held.current) held.current = false;
        else onTap();
      }}
    >
      <span className="token__oval">
        {revealed && seat.role ? <RoleIcon role={seat.role} line={4.2} /> : revealed ? <Icon name="help" /> : <span className="token__inside">{name}</span>}
        {revealed && isMistaken(seat) && seat.believes && (
          <span className="token__belief">
            <RoleIcon role={seat.believes} line={7} />
          </span>
        )}
        {dead && (
          <span className="token__vote" data-spent={seat.ghostVote && !flags.spent ? undefined : ''}>
            <Icon name="hand" label={seat.ghostVote && !flags.spent ? 'Has a vote left' : 'Vote used'} />
          </span>
        )}
        {flags.ready && !revealed && (
          <span className="token__today">
            <Icon name="check" label="Has seen their character" />
          </span>
        )}
        {skull && <Icon name="skull" className="token__skull" line={4} />}
        {!revealed && (raised || pointed || (flags.accused && !skull)) && (
          <span className="token__today">
            {raised && <Icon name="hand" label="Votes" />}
            {pointed && <Icon name="point" label="Has nominated today" />}
            {flags.accused && !skull && <Icon name="blade" label="Was nominated today" />}
          </span>
        )}
        {marks.length > 0 && (
          <span className="token__marks">
            {marks.slice(0, 3).map((token) => (
              <span key={token.id} className="mark" data-kind={token.kind} data-void={holds(game, token) ? undefined : ''} title={markTitle(token)}>
                <MarkIcon token={token} />
              </span>
            ))}
            {marks.length > 3 && <span className="mark mark--more">+{marks.length - 3}</span>}
          </span>
        )}
      </span>
      {revealed && (
        <span className="token__label">
          <b>{name}</b>
          {roomy && seat.role && <small>{roleName(seat.role)}</small>}
        </span>
      )}
    </button>
  );
}
