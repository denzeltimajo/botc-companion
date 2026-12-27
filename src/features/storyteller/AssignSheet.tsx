import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { act, drawPool, enabledRoles, gameStore, listRole, useGame, usePreset } from '../../app/store';
import { assignRole, dealRest, onlyDemon, takeAllBack } from '../../game/game';
import { secureRng } from '../../game/random';
import { isDemon, roleName, teamOf } from '../../game/roles';
import { isMistaken, players, seatName } from '../../game/seating';
import { drawRunsDry } from '../../game/setup';
import { ROLE_IDS, type RoleId } from '../../game/types';
import { Cta, HoldButton, IconButton, Pill } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { RolePicker } from './RolePicker';
import { StrayNote } from './Secrets';
import { BeliefPicker } from './pickers';
import { RoleChip } from './marks';
import { openStore } from './session';

/**
 * Decides who gets what. The next player without a character is always up, so going round the table takes one tap each.
 * Opens straight away only while there is nothing to hide, or from a page that is private itself (`unlocked`).
 * `onClose` says whether everyone has a character now.
 */
export function AssignSheet({ onClose, unlocked = false }: { onClose: (finished: boolean) => void; unlocked?: boolean }) {
  const game = useGame((g) => g);
  const everyone = players(game);
  const [at, setAt] = useState(() => (everyone.find((s) => s.role === null) ?? everyone[0])?.id);
  const [picking, setPicking] = useState<'role' | 'belief' | null>(null);
  const [open, setOpen] = useState(() => unlocked || openStore.get() || everyone.every((s) => s.role === null));
  const row = useRef<HTMLLIElement>(null);
  const always = onlyDemon(new Set(usePreset().roles));
  const seat = everyone.find((s) => s.id === at) ?? everyone[0];

  useEffect(() => {
    row.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [at, open]);
  // Shut again whenever the phone is put away.
  useEffect(() => {
    const cover = () => {
      if (document.visibilityState === 'hidden' && players(gameStore.get().game).some((s) => s.role !== null)) setOpen(false);
    };
    document.addEventListener('visibilitychange', cover);
    return () => document.removeEventListener('visibilitychange', cover);
  }, []);
  if (!seat) return null;

  const name = seatName(game, seat.id);
  const holder = (role: RoleId) => everyone.find((s) => s.role === role && s.id !== seat.id);
  const cast = ROLE_IDS.filter((id) => game.bag.includes(id) || (id === always && !game.bag.some(isDemon)));
  const left = cast.filter((id) => !everyone.some((s) => s.role === id));
  const missing = everyone.filter((s) => s.role === null).length;
  // Someone who has a character already can also trade with the others.
  const offered = seat.role ? [...left, ...cast.filter((id) => holder(id))] : left;
  const canDeal = missing > 0 && game.bag.length <= everyone.length && (left.length > 0 || !drawRunsDry(everyone.length, game.bag, drawPool()));

  const give = (role: RoleId) => {
    listRole(role);
    act(`Give ${name} the ${roleName(role)}`, (g) => assignRole(g, seat.id, role, enabledRoles(), secureRng));
    const now = players(gameStore.get().game);
    const from = now.findIndex((s) => s.id === seat.id);
    const next = [...now.slice(from + 1), ...now.slice(0, from)].find((s) => s.role === null);
    if (next) setAt(next.id);
  };

  const heading = (
    <header>
      <h2 className="display">Who gets what</h2>
      <p className="micro dim">{missing === 0 ? 'Everyone has a character' : `${everyone.length - missing} of ${everyone.length} have a character`}</p>
      <IconButton icon="close" label="Close" onClick={() => onClose(false)} />
    </header>
  );
  if (!open)
    return createPortal(
      <div className="overlay assign" role="dialog" aria-modal="true" aria-label="Who gets what">
        {heading}
        <div className="assign__shut">
          <Icon name="eye-closed" line={3} />
          <p>This page shows who everyone is. Make sure nobody can see your phone.</p>
          <HoldButton className="unlock" onDone={() => setOpen(true)}>
            Hold to open
          </HoldButton>
        </div>
      </div>,
      document.body,
    );

  return createPortal(
    <div className="overlay assign" role="dialog" aria-modal="true" aria-label="Who gets what">
      {heading}

      <ol className="assign__players">
        {everyone.map((s) => (
          <li key={s.id} ref={s.id === seat.id ? row : undefined}>
            <button type="button" aria-pressed={s.id === seat.id} onClick={() => setAt(s.id)}>
              <b>{seatName(game, s.id)}</b>
              {s.role ? (
                <span className="assign__role" data-team={teamOf(s.role)}>
                  <RoleIcon role={s.role} line={4.6} />
                  <span>
                    <span className="caps">{roleName(s.role)}</span>
                    {s.believes && <small>thinks {roleName(s.believes)}</small>}
                  </span>
                  {s.given && <Icon name="check" label="chosen by you" className="assign__check" />}
                </span>
              ) : (
                <span className="dim">{s.id === seat.id ? 'Choosing now' : 'Nothing yet'}</span>
              )}
            </button>
            {s.role && (
              <IconButton
                icon="undo"
                label={`Take the ${roleName(s.role)} back from ${seatName(game, s.id)}`}
                onClick={() => {
                  act(`Take the ${roleName(s.role!)} back`, (g) => assignRole(g, s.id, null, enabledRoles(), secureRng));
                  setAt(s.id);
                }}
              />
            )}
          </li>
        ))}
      </ol>

      <section className="assign__panel" aria-label={`Characters for ${name}`}>
        <h3 className="caps">
          {name} <em>is the{seat.role ? ` ${roleName(seat.role)}` : ''}</em>
        </h3>
        {isMistaken(seat) && (
          <div className="line">
            <span className="micro dim">Thinks they are</span>
            <RoleChip role={seat.believes} onClick={() => setPicking('belief')} />
          </div>
        )}
        {missing === 0 && <StrayNote game={game} />}
        {seat.role && <p className="fine dim">Tap another. If someone has it, the two trade.</p>}
        <ul className="assign__offer">
          {offered.map((id) => {
            const other = holder(id);
            return (
              <li key={id}>
                <button type="button" data-team={teamOf(id)} data-held={other ? '' : undefined} onClick={() => give(id)}>
                  <RoleIcon role={id} line={4.6} />
                  <span className="caps">{roleName(id)}</span>
                  {other && <small>{seatName(game, other.id)}</small>}
                </button>
              </li>
            );
          })}
          <li>
            <button type="button" className="assign__other" onClick={() => setPicking('role')}>
              <Icon name="plus" />
              <span className="caps">Any other</span>
            </button>
          </li>
        </ul>
        <div className="assign__foot">
          <div className="actions">
            {canDeal && (
              <Pill icon="dice" onClick={() => act('Deal the rest', (g) => dealRest(g, drawPool(), enabledRoles(), secureRng))}>
                {missing === everyone.length ? 'At random' : 'The rest at random'}
              </Pill>
            )}
            {missing < everyone.length && (
              <Pill
                icon="undo"
                onClick={() => {
                  act('Take all characters back', takeAllBack);
                  setAt(everyone[0]!.id);
                }}
              >
                Take all back
              </Pill>
            )}
          </div>
          <Cta icon="check" quiet={missing > 0} onClick={() => onClose(missing === 0)}>
            {missing === 0 ? 'Done' : 'Finish later'}
          </Cta>
        </div>
      </section>

      {picking === 'belief' && <BeliefPicker id={seat.id} onClose={() => setPicking(null)} />}
      {picking === 'role' && (
        <RolePicker
          title={`${name} is the…`}
          value={seat.role}
          more
          note={(role) => (holder(role) ? seatName(game, holder(role)!.id) : null)}
          onClose={() => setPicking(null)}
          onPick={(role) => {
            setPicking(null);
            give(role);
          }}
        />
      )}
    </div>,
    document.body,
  );
}
