import { useEffect } from 'react';
import { act, enabledRoles, toggleRole, useGame, useSettings } from '../../app/store';
import { dealBag, fillBag } from '../../game/game';
import { secureRng } from '../../game/random';
import { ROLES, TEAMS, TEAM_LABEL } from '../../game/roles';
import { players } from '../../game/seating';
import { MAX_PLAYERS, MIN_PLAYERS, checkBag } from '../../game/setup';
import type { RoleId } from '../../game/types';
import { Cta, Pill } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { PageTitle } from './PageTitle';
import { openStore, tabStore } from './session';

/** Before the game: which characters go in the bag. */
export function CharactersPage() {
  const bag = useGame((g) => g.bag);
  const count = useGame((g) => players(g).length);
  const enabledList = useSettings((s) => s.enabled);
  const enabled = enabledRoles();
  const playable = count >= MIN_PLAYERS && count <= MAX_PLAYERS;

  // Arrive with a legal set already drawn, so a new storyteller can just carry on.
  useEffect(() => {
    if (bag.length === 0 && playable) act('Draw characters', (g) => fillBag(g, enabledRoles(), secureRng));
  }, [bag.length, playable]);

  const check = checkBag(count, bag, enabled);
  const toggle = (id: RoleId) =>
    act('Change the bag', (g) => {
      g.bag = g.bag.includes(id) ? g.bag.filter((r) => r !== id) : [...g.bag, id];
    });

  return (
    <div className="page grain">
      <PageTitle lines={['Fill', 'the bag']} note={`${bag.length} of ${count} characters`} />

      <ul className="ledger tally micro" aria-label="Characters in the bag by type">
        {TEAMS.map((team) => (
          <li key={team} data-off={check.counts[team] === check.expected[team] ? undefined : ''}>
            <span>{TEAM_LABEL[team].many}</span>
            <span>
              {check.counts[team]} / {check.expected[team]}
            </span>
          </li>
        ))}
      </ul>
      {check.issues.length > 0 && (
        <ul className="issues">
          {check.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
      <div className="actions">
        <Pill icon="dice" onClick={() => act('Draw characters', (g) => fillBag(g, enabledRoles(), secureRng))} disabled={!playable}>
          Draw at random
        </Pill>
        <Pill icon="close" onClick={() => act('Empty the bag', (g) => void (g.bag = []))} disabled={bag.length === 0}>
          Empty
        </Pill>
      </div>

      {TEAMS.map((team) => (
        <section key={team} className="roster" data-team={team}>
          <h2 className="micro">
            <span>{TEAM_LABEL[team].many}</span>
            <span className="dim">{TEAM_LABEL[team].about}</span>
          </h2>
          <ul>
            {ROLES.filter((r) => r.team === team).map((role) => {
              const on = enabledList.includes(role.id);
              const inBag = bag.includes(role.id);
              return (
                <li key={role.id}>
                  <button
                    type="button"
                    aria-pressed={inBag}
                    data-off={on ? undefined : ''}
                    onClick={() => (on || inBag ? toggle(role.id) : toggleRole(role.id))}
                    aria-label={on ? role.name : `${role.name}, switched off. Switch on.`}
                  >
                    <RoleIcon role={role.id} line={4} />
                    <span className="caps">{role.name}</span>
                    {on ? inBag && <Icon name="check" /> : <small className="micro">Off</small>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="fine dim">
        Characters marked Off are hidden from the players’ guide and never drawn. Change them in Guide.
      </p>

      <div className="page__next">
        <Cta
          disabled={!playable || bag.length !== count}
          onClick={() => {
            act('Deal characters', (g) => dealBag(g, enabledRoles(), secureRng));
            openStore.set(false);
            tabStore.set('grimoire');
          }}
        >
          Deal <em>them out</em>
        </Cta>
      </div>
    </div>
  );
}
