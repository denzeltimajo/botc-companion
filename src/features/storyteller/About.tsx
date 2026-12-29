import type { ReactNode } from 'react';
import { enabledRoles } from '../../app/store';
import { MEETING, RUN, meaningOf, signsOn, tonight } from '../../game/coach';
import { TEAM_LABEL, alignmentOf, linesFor, roleName, roleOf, wakesLabel } from '../../game/roles';
import { aliveDemon, isAlive, isMistaken, players, seatById, seatName } from '../../game/seating';
import type { Game, RoleId } from '../../game/types';
import { Sheet } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { MarkIcon, markTitle } from './marks';

/** What there is to read about: a character, or the evil team meeting on the first night. */
export type Topic = { kind: 'role'; role: RoleId; seat?: string } | { kind: 'minions' } | { kind: 'demon' };

/** Everything the storyteller has to know about a character, without leaving the page they are on. */
export function AboutSheet({ game, topic, onClose, theme }: { game: Game; topic: Topic; onClose: () => void; theme?: 'night' | 'day' }) {
  const meeting = topic.kind === 'role' ? null : topic.kind;
  const role = topic.kind === 'role' ? roleOf(topic.role) : roleOf(aliveDemon(game)?.role ?? 'imp');
  const seat = topic.kind === 'role' ? seatById(game, topic.seat) : undefined;
  // Read up as whoever they think they are, there is more to it.
  const mistaken = seat && isMistaken(seat) && role.id !== seat.role ? seat.role : null;
  // Nothing about characters who cannot be in this game.
  const listed = [...enabledRoles(), ...players(game).flatMap((s) => (s.role ? [s.role] : []))];
  const run = (id: RoleId): string[] => {
    const lines = linesFor([...listed, id], RUN[id]);
    return lines.length > 0 ? lines : RUN[id];
  };

  return (
    <Sheet title={meeting === 'minions' ? 'Minions' : meeting === 'demon' ? 'Demon' : role.name} onClose={onClose} {...(theme ? { theme } : {})}>
      <div className="about" data-team={meeting === 'minions' ? 'minion' : role.team}>
        {!meeting && (
          <header>
            <RoleIcon role={role.id} line={3.2} tint />
            <p className="micro">
              <span className="tint">{TEAM_LABEL[role.team].one}</span> <span className="dim">· {alignmentOf(role.id)}</span>
            </p>
            <p className="dim">{wakesLabel(role)}</p>
          </header>
        )}
        <h3 className="micro dim">What you do</h3>
        <Points lines={meeting ? MEETING[meeting] : run(role.id)} />
        {seat && mistaken && (
          <>
            <h3 className="micro dim">
              But {seatName(game, seat.id)} is the {roleName(mistaken)}
            </h3>
            <Points lines={run(mistaken)} />
          </>
        )}
        {!meeting && (
          <>
            <h3 className="micro dim">What the player has read</h3>
            <p>{role.ability}</p>
          </>
        )}
      </div>
    </Sheet>
  );
}

const Points = ({ lines }: { lines: readonly string[] }) => (
  <ul className="about__points">
    {lines.map((line) => (
      <li key={line}>{line}</li>
    ))}
  </ul>
);

/** Who wakes tonight, and what all the signs mean. */
export function TonightSheet({ game, now, onClose }: { game: Game; now: string; onClose: () => void }) {
  const turns = tonight(game, now);
  return (
    <Sheet title={<>Who wakes <em>tonight</em></>} onClose={onClose}>
      <p className="dim">For your eyes only. They wake in this order, and the big button takes you from one to the next.</p>
      <ol className="turns">
        {turns.map(({ key, role, title, who, state, note }) => (
          <li key={key} data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
            {role ? <RoleIcon role={role} line={4.6} tint /> : <Icon name="players" line={4.6} />}
            <span>
              <span className="caps">{title}</span>
              {(note || state === 'skipped') && <small>{state === 'skipped' ? 'Skipped' : note}</small>}
            </span>
            <span className="turns__who">{who}</span>
            {state === 'done' ? <Icon name="check" label="Done" /> : state === 'now' ? <Icon name="arrow-left" label="Now" /> : <i />}
          </li>
        ))}
      </ol>
      <Signs game={game} />
    </Sheet>
  );
}

/** The small signs at the players' ovals, in words. */
export function Signs({ game }: { game: Game }): ReactNode {
  const signs = signsOn(game);
  const mistaken = players(game).filter((s) => isMistaken(s) && s.believes);
  const voters = players(game).filter((s) => !isAlive(s) && s.ghostVote);
  if (signs.length === 0 && mistaken.length === 0 && voters.length === 0) return null;
  return (
    <section className="signlist">
      <h2 className="micro dim">Signs on the table</h2>
      <ul>
        {mistaken.map((seat) => (
          <li key={seat.id}>
            <span className="mark mark--belief">
              <RoleIcon role={seat.believes!} line={7} />
            </span>
            <p>
              <b>{seatName(game, seat.id)}</b> believes they are the {roleName(seat.believes!)}. <span className="dim">They are the {roleName(seat.role!)}.</span>
            </p>
          </li>
        ))}
        {signs.map(({ token, who, works }) => (
          <li key={token.id}>
            <span className="mark" data-kind={token.kind} data-void={works ? undefined : ''}>
              <MarkIcon token={token} />
            </span>
            <p>
              <b>
                {who}: {markTitle(token)}.
              </b>{' '}
              <span className="dim">{meaningOf(token, works)}</span>
            </p>
          </li>
        ))}
        {voters.length > 0 && (
          <li>
            <span className="mark">
              <Icon name="hand" />
            </span>
            <p>
              <b>{voters.map((s) => seatName(game, s.id)).join(', ')}: dead, with one vote left.</b> <span className="dim">They may use it once in the rest of the game.</span>
            </p>
          </li>
        )}
      </ul>
    </section>
  );
}

export const topicOf = (role: RoleId, seat?: string): Topic => ({ kind: 'role', role, ...(seat ? { seat } : {}) });
