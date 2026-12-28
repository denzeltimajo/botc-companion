import { useState } from 'react';
import { useHeld } from '../../app/hooks';
import { useGame } from '../../app/store';
import { TEAMS, roleName, teamOf, teamTitle } from '../../game/roles';
import { isAlive, players, seatName } from '../../game/seating';
import { evilLearns } from '../../game/setup';
import type { RoleId } from '../../game/types';
import { HoldButton } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { AboutSheet, Signs, topicOf, type Topic } from './About';
import { PageTitle } from './PageTitle';
import { Secrets } from './Secrets';
import { identity } from './marks';
import { openStore } from './session';

/** During the game: who is who, and everything that has happened. Shut by day unless held open. */
export function SecretsPage() {
  const game = useGame((g) => g);
  const open = openStore.use((o) => o);
  const [about, setAbout] = useState<Topic | null>(null);
  if (!open && game.stage !== 'over')
    return (
      <div className="page page--shut grain">
        <PageTitle lines={['Nothing', 'to see']} note="Characters and history are covered" />
        {/* At a small table the Demon learns nothing, unless the storyteller has decided otherwise. */}
        {evilLearns(game) && game.bluffs.length > 0 && <Bluffs roles={game.bluffs} />}
        <HoldButton className="unlock" onDone={() => openStore.set(true)}>
          Hold to open everything
        </HoldButton>
      </div>
    );

  return (
    <div className="page grain">
      <PageTitle lines={['Who', 'is who']} note="For your eyes only" />
      {TEAMS.map((team) => {
        const held = players(game).filter((s) => s.role && teamOf(s.role) === team);
        if (held.length === 0) return null;
        return (
          <section key={team} className="inplay" data-team={team}>
            <h2 className="micro dim">{teamTitle(team, held.length)}</h2>
            <ul className="ledger">
              {held.map((seat) => (
                <li key={seat.id} data-dead={isAlive(seat) ? undefined : ''}>
                  <button type="button" aria-label={`${seatName(game, seat.id)}, ${identity(seat)}: what this character does`} onClick={() => setAbout(topicOf(seat.role!, seat.id))}>
                    <span className="inplay__role">
                      <RoleIcon role={seat.role!} line={4.4} tint />
                      <span className="caps">{identity(seat)}</span>
                    </span>
                    <span>{seatName(game, seat.id)}</span>
                    <Icon name="help" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <Signs game={game} />
      <Secrets />
      <section className="history">
        <h2 className="micro dim">History</h2>
        {game.log.length === 0 ? (
          <p className="dim">Nothing yet.</p>
        ) : (
          <ol>
            {[...game.log].reverse().map((entry) => (
              <li key={entry.id}>
                <span className="micro dim">{entry.when}</span>
                <span>{entry.text}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {about && <AboutSheet game={game} topic={about} theme={game.stage === 'day' ? 'day' : 'night'} onClose={() => setAbout(null)} />}
    </div>
  );
}

/**
 * The three characters the Demon can claim, and nothing else. They are there while a finger is down, like the characters in
 * the grimoire by day, and gone as soon as it lifts. Covered, not even their colors show.
 */
function Bluffs({ roles }: { roles: readonly RoleId[] }) {
  const { held, props } = useHeld();
  return (
    <section className="bluffs">
      <h2 className="micro dim">The Demon’s three bluffs</h2>
      <button type="button" className="peek" data-held={held ? '' : undefined} aria-label={held ? undefined : 'Hold to see the Demon’s three bluffs'} {...props}>
        <span className="slots">
          {roles.map((id) => (
            <span key={id} className="slot slot--tall" data-team={held ? teamOf(id) : undefined}>
              {held ? (
                <>
                  <RoleIcon role={id} line={4.4} />
                  <span className="caps">{roleName(id)}</span>
                </>
              ) : (
                <Icon name="eye-closed" />
              )}
            </span>
          ))}
        </span>
        <span className="peek__hold micro">
          <Icon name={held ? 'eye' : 'eye-closed'} />
          {held ? 'Let go to hide' : 'Hold to see them'}
        </span>
      </button>
    </section>
  );
}
