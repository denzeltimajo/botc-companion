import { useEffect } from 'react';
import { act, allowRoles, drawPool, enabledRoles, useGame, useSettings } from '../../app/store';
import { dealBag, fillBag, refreshBag } from '../../game/game';
import { secureRng } from '../../game/random';
import { ROLES, TEAMS, TEAM_LABEL } from '../../game/roles';
import { players } from '../../game/seating';
import { MAX_PLAYERS, MIN_PLAYERS, checkBag, missingFromPool } from '../../game/setup';
import type { RoleId } from '../../game/types';
import { Cta, Pill } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { PageTitle } from './PageTitle';
import { openStore, tabStore } from './session';

/** Before the game. The storyteller decides which characters can come up, and the bag is drawn from those at random. */
export function CharactersPage() {
  const bag = useGame((g) => g.bag);
  const count = useGame((g) => players(g).length);
  const dealt = useGame((g) => players(g).some((s) => s.role !== null));
  const enabled = useSettings((s) => s.enabled);
  const leftOut = useSettings((s) => s.leftOut);
  const playable = count >= MIN_PLAYERS && count <= MAX_PLAYERS;
  const canBeDrawn = (id: RoleId) => enabled.includes(id) && !leftOut.includes(id);

  // Keeps a bag ready as players come and go, and as characters are switched off in the guide.
  // Opening this page never takes back characters that have already been handed out.
  useEffect(() => {
    if (playable && !dealt) act('Draw characters', (g) => refreshBag(g, drawPool(), enabledRoles(), secureRng));
  }, [playable, dealt, count, bag, enabled, leftOut]);

  const allow = (ids: RoleId[], allowed: boolean) => {
    allowRoles(ids, allowed);
    if (playable) act('Change who can be drawn', (g) => refreshBag(g, drawPool(), enabledRoles(), secureRng));
  };

  const check = checkBag(count, bag, enabledRoles());
  const unseated = count - bag.length;
  const missing = playable && !dealt ? missingFromPool(count, bag, drawPool()) : [];
  const notes =
    dealt && playable && unseated > 0
      ? [`${unseated} ${unseated === 1 ? 'player has' : 'players have'} no character yet. Tap their ${unseated === 1 ? 'seat' : 'seats'} in the Grimoire, or draw again to start over.`]
      : missing.length > 0
        ? missing
        : check.issues;

  return (
    <div className="page grain">
      <PageTitle lines={['Fill', 'the bag']} note={`${bag.length} of ${count} drawn`} />
      <p>Tap a character to choose whether it can be drawn. Only you see this. The players’ guide does not change.</p>

      <ul className="legend-row micro" aria-hidden="true">
        <li>
          <i data-state="drawn" /> In the bag
        </li>
        <li>
          <i data-state="allowed" /> Can be drawn
        </li>
        <li>
          <i data-state="out" /> Left out
        </li>
      </ul>

      {notes.length > 0 && (
        <ul className="issues">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      <div className="actions">
        <Pill icon="dice" onClick={() => act('Draw characters', (g) => fillBag(g, drawPool(), enabledRoles(), secureRng))} disabled={!playable}>
          Draw again
        </Pill>
      </div>

      {TEAMS.map((team) => {
        const roles = ROLES.filter((r) => r.team === team);
        const listed = roles.filter((r) => enabled.includes(r.id)).map((r) => r.id);
        const allowed = listed.filter(canBeDrawn);
        return (
          <section key={team} className="roster" data-team={team}>
            <header>
              <h2 className="caps tint">{TEAM_LABEL[team].many}</h2>
              <p className="micro" data-off={check.counts[team] === check.expected[team] ? undefined : ''}>
                {check.counts[team]} / {check.expected[team]} drawn
                {team !== 'demon' && <span className="dim"> from {allowed.length}</span>}
              </p>
              {team !== 'demon' && (
                <span className="roster__all">
                  <button type="button" className="micro" disabled={allowed.length === listed.length} onClick={() => allow(listed, true)} aria-label={`Allow all ${TEAM_LABEL[team].many}`}>
                    All
                  </button>
                  <button type="button" className="micro" disabled={allowed.length === 0} onClick={() => allow(listed, false)} aria-label={`Leave out all ${TEAM_LABEL[team].many}`}>
                    None
                  </button>
                </span>
              )}
            </header>
            <ul>
              {roles.map((role) => {
                const on = canBeDrawn(role.id);
                const drawn = bag.includes(role.id);
                const hidden = !enabled.includes(role.id);
                return (
                  <li key={role.id}>
                    <button
                      type="button"
                      data-state={drawn ? 'drawn' : on ? 'allowed' : 'out'}
                      aria-pressed={on}
                      aria-label={`${role.name}, ${drawn ? 'in the bag' : on ? 'can be drawn' : hidden ? 'switched off in the guide' : 'left out'}`}
                      disabled={role.id === 'imp'}
                      onClick={() => allow([role.id], !on)}
                    >
                      <RoleIcon role={role.id} line={4} />
                      <span className="caps">{role.name}</span>
                      {drawn ? <Icon name="check" className="roster__state" /> : hidden && <small className="micro roster__state">Off</small>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p className="fine dim">
        Leave exactly as many as you need and you have picked the bag by hand. Characters marked Off are switched off in Guide, so players do not see
        them either.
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
