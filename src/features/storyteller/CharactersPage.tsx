import { useState } from 'react';
import { act, allowRoles, drawPool, enabledRoles, gameStore, listRole, listRoles, undo, useGame, useSettings } from '../../app/store';
import { clearBag, dealRest, fillBag, handPicked, toggleInBag } from '../../game/game';
import { secureRng } from '../../game/random';
import { ROLES, TEAMS, TEAM_LABEL } from '../../game/roles';
import { players } from '../../game/seating';
import { MAX_PLAYERS, MIN_PLAYERS, checkBag, drawRunsDry } from '../../game/setup';
import type { RoleId } from '../../game/types';
import { Cta, IconButton, Pill } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { AssignSheet } from './AssignSheet';
import { PageTitle } from './PageTitle';
import { openStore, tabStore } from './session';

/**
 * Before the game: which characters are in it. Two separate things are decided here, with a control each.
 * Tapping a character puts it in the game or takes it out. The dice next to it only says whether a random draw may use it.
 */
export function CharactersPage() {
  const game = useGame((g) => g);
  const lastChange = gameStore.use((s) => s.past[s.past.length - 1]?.label);
  const enabled = useSettings((s) => s.enabled);
  const leftOut = useSettings((s) => s.leftOut);
  const [assigning, setAssigning] = useState(false);

  const everyone = players(game);
  const count = everyone.length;
  const playable = count >= MIN_PLAYERS && count <= MAX_PLAYERS;
  // The Demon is always in, even before anything has been picked.
  const cast: RoleId[] = game.bag.includes('imp') ? game.bag : [...game.bag, 'imp'];
  const picked = handPicked(game);
  const drawable = (id: RoleId) => enabled.includes(id) && !leftOut.includes(id);
  const check = checkBag(count, cast, enabledRoles());
  const untouched = cast.length === 1;
  const byChance = cast.filter((id) => id !== 'imp' && !picked.includes(id)).length;
  const runsDry = playable && drawRunsDry(count, cast, drawPool());
  const notes = runsDry ? ['Too few characters may be picked at random to fill this table. Turn on more dice, or pick the rest yourself.', ...check.issues] : check.issues;

  const draw = (stay: readonly RoleId[]) => act('Draw characters', (g) => fillBag(g, drawPool(), enabledRoles(), secureRng, stay));
  const toGrimoire = () => {
    openStore.set(false);
    tabStore.set('grimoire');
  };
  const deal = () => {
    act('Deal characters', (g) => dealRest(g, drawPool(), enabledRoles(), secureRng));
    toGrimoire();
  };
  // Left out of the draw and not in the game either, so players need not read about them.
  const unused = ROLES.map((r) => r.id).filter((id) => leftOut.includes(id) && !cast.includes(id));
  const listed = unused.filter((id) => enabled.includes(id));
  const without = everyone.filter((s) => s.role === null).length;
  const extra = cast.length - count;

  return (
    <div className="page grain">
      <PageTitle lines={['Pick the', 'characters']} note={`Step 1 of 4 · ${cast.length} of ${count} picked`}>
        <IconButton icon="undo" caption="Undo" label={lastChange ? `Undo: ${lastChange}` : 'Nothing to undo'} disabled={!lastChange} onClick={undo} />
      </PageTitle>
      <p>
        Tap the characters you want in this game, or let the button below pick them for you. The <Icon name="dice" label="dice" className="inline-icon" /> on a character
        only says whether it may be picked at random.
      </p>

      <div className="actions">
        {byChance > 0 && check.missing === 0 && (
          <Pill icon="dice" onClick={() => draw(picked)} disabled={!playable}>
            {picked.length > 0 ? `Pick the other ${byChance} again` : 'Pick others'}
          </Pill>
        )}
        <Pill icon="close" onClick={() => act('Clear the bag', clearBag)} disabled={untouched}>
          Clear
        </Pill>
      </div>

      {TEAMS.map((team) => {
        const roles = ROLES.filter((r) => r.team === team);
        const dice = roles.filter((r) => drawable(r.id)).length;
        return (
          <section key={team} className="roster" data-team={team}>
            <header>
              <h2 className="caps tint">{TEAM_LABEL[team].many}</h2>
              <p className="micro" data-off={check.counts[team] > check.expected[team] ? '' : undefined}>
                {check.counts[team]} <span className="dim">of {check.expected[team]}</span>
              </p>
              {team !== 'demon' && (
                <span className="roster__all" role="group" aria-label={`Picked at random, ${TEAM_LABEL[team].many}`}>
                  <Icon name="dice" />
                  <button type="button" className="micro" disabled={dice === roles.length} onClick={() => allowRoles(roles.map((r) => r.id), true)}>
                    All
                  </button>
                  <button type="button" className="micro" disabled={dice === 0} onClick={() => allowRoles(roles.map((r) => r.id), false)}>
                    None
                  </button>
                </span>
              )}
            </header>
            <ul>
              {roles.map(({ id, name }) => {
                const isIn = cast.includes(id);
                const byHand = picked.includes(id);
                const may = drawable(id);
                return (
                  <li key={id} data-in={isIn ? '' : undefined}>
                    <button
                      type="button"
                      className="roster__pick"
                      aria-pressed={isIn}
                      aria-label={`${name}, ${isIn ? (byHand ? 'in the game, picked by you' : 'in the game') : 'not in the game'}`}
                      disabled={id === 'imp'}
                      onClick={() => {
                        if (!isIn) listRole(id);
                        act(isIn ? `Take out the ${name}` : `Put in the ${name}`, (g) => toggleInBag(g, id));
                      }}
                    >
                      <RoleIcon role={id} line={4} />
                      <span className="caps">{name}</span>
                      {isIn && (byHand || id === 'imp') && <Icon name="check" className="roster__check" />}
                      {!enabled.includes(id) && <small className="micro">Not in the guide</small>}
                    </button>
                    {id !== 'imp' && (
                      <button
                        type="button"
                        className="roster__dice"
                        aria-pressed={may}
                        aria-label={`${name} ${may ? 'may be picked at random' : 'is never picked at random'}`}
                        onClick={() => allowRoles([id], !may)}
                      >
                        <Icon name="dice" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p className="fine dim">A check marks what you picked yourself. Those stay when the app picks again. Players never see any of this. Characters without dice stay in their guide, unless you hide them there.</p>

      <div className="page__next page__next--two">
        {/* Down here, so that a note coming or going never moves the tiles under a finger. */}
        {notes.length > 0 && (
          <ul className="issues">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
        {unused.length > 0 && (
          <Pill icon={listed.length > 0 ? 'eye-closed' : 'eye'} onClick={() => (listed.length > 0 ? listRoles(listed, false) : listRoles(unused, true))}>
            {listed.length > 0 ? `Hide ${listed.length} from the players’ guide` : `Show ${unused.length} in the players’ guide again`}
          </Pill>
        )}
        {check.missing > 0 || !playable ? (
          <Cta icon="dice" disabled={!playable || runsDry} onClick={() => draw(cast)}>
            Pick <em>{!playable ? 'for me' : untouched ? `${check.missing} for me` : `${check.missing} more for me`}</em>
          </Cta>
        ) : extra > 0 ? (
          <Cta disabled onClick={() => {}}>
            Take <em>{extra} out</em>
          </Cta>
        ) : without > 0 ? (
          <Cta icon="dice" onClick={deal}>
            Hand <em>{without === count ? 'them out' : 'out the rest'}</em>
          </Cta>
        ) : (
          <Cta onClick={toGrimoire}>
            To <em>the grimoire</em>
          </Cta>
        )}
        <Cta quiet icon="players" disabled={!playable} onClick={() => setAssigning(true)}>
          Who <em>gets what</em>
        </Cta>
      </div>

      {assigning && (
        <AssignSheet
          onClose={(finished) => {
            setAssigning(false);
            if (finished) toGrimoire();
          }}
        />
      )}
    </div>
  );
}
