import { act, enabledRoles, listRole, useGame } from '../../app/store';
import { setBelief, setBluff, setHerring } from '../../game/game';
import { hintSeat, setHintNone, setHintPlayer, setHintRole } from '../../game/hints';
import { secureRng } from '../../game/random';
import { PAIRS } from '../../game/readings';
import { alignmentOf, roleName, teamOf } from '../../game/roles';
import { players, seatById, seatName } from '../../game/seating';
import { bluffChoices } from '../../game/setup';
import type { PairRole, RoleId } from '../../game/types';
import { Pill, Sheet } from '../../ui/Controls';
import { RoleIcon } from '../../ui/Icon';
import { RolePicker } from './RolePicker';
import { identity } from './marks';

/** Which Townsfolk the Drunk believes they are. There is only one of each, so none that somebody really is. */
export function BeliefPicker({ id, onClose }: { id: string; onClose: () => void }) {
  const game = useGame((g) => g);
  const now = seatById(game, id)?.believes ?? null;
  const held = players(game).map((s) => s.role);
  return (
    <RolePicker
      title={`${seatName(game, id)} thinks they are the…`}
      value={now}
      options={(role) => role === now || (teamOf(role) === 'townsfolk' && !held.includes(role))}
      note={(role) => (game.stage === 'setup' && game.bluffs.includes(role) ? 'Now one of the Demon’s three' : null)}
      onClose={onClose}
      onPick={(role) => {
        // They will look it up, and must find it.
        listRole(role);
        act('Change what the Drunk thinks', (g) => setBelief(g, id, role, enabledRoles(), secureRng));
        onClose();
      }}
    >
      <p className="fine dim picker__hint">Every Townsfolk that nobody really is.</p>
    </RolePicker>
  );
}

/** One of the three characters the Demon is shown on the first night. */
export function BluffPicker({ index, onClose }: { index: number; onClose: () => void }) {
  const game = useGame((g) => g);
  const pool = bluffChoices(game, enabledRoles());
  const now = game.bluffs[index] ?? null;
  return (
    <RolePicker
      title="Safe for the Demon to claim"
      value={now}
      options={(role) => pool.includes(role)}
      note={(role) => (role !== now && game.bluffs.includes(role) ? 'One of the three already' : null)}
      onClose={onClose}
      onPick={(role) => {
        act('Change what the Demon may claim', (g) => setBluff(g, index, role));
        onClose();
      }}
    >
      <p className="fine dim picker__hint">Every good character that nobody has.</p>
    </RolePicker>
  );
}

/** Who always looks like the Demon to the Fortune Teller. */
export function HerringPicker({ onClose }: { onClose: () => void }) {
  const game = useGame((g) => g);
  const good = players(game).filter((s) => s.role && alignmentOf(s.role) === 'good');
  return (
    <Sheet title="The red herring" onClose={onClose}>
      <p className="fine dim picker__hint">Any good player, even the Fortune Teller. They are never told.</p>
      <section className="picker">
        <ul>
          {good.map((seat) => (
            <li key={seat.id}>
              <button
                type="button"
                data-team={teamOf(seat.role!)}
                aria-pressed={seat.tokens.some((t) => t.kind === 'herring')}
                onClick={() => {
                  act('Change the red herring', (g) => setHerring(g, seat.id));
                  onClose();
                }}
              >
                <RoleIcon role={seat.role!} line={4.4} />
                <span className="caps">{seatName(game, seat.id)}</span>
                <small>{identity(seat)}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </Sheet>
  );
}

/** What one of the two players is said to be. Below each character stands who really has it. */
export function HintRolePicker({ which, onClose }: { which: PairRole; onClose: () => void }) {
  const game = useGame((g) => g);
  const hint = game.hints?.[which];
  const self = hintSeat(game, which);
  const everyone = players(game);
  const holder = (role: RoleId) => everyone.find((s) => s.role === role && s.id !== self?.id);
  return (
    <RolePicker
      title="One of the two is the…"
      value={hint?.role ?? null}
      options={(role) => teamOf(role) === PAIRS[which] && role !== which}
      note={(role) => {
        const seat = holder(role);
        return seat ? seatName(game, seat.id) : 'Nobody';
      }}
      onClose={onClose}
      onPick={(role) => {
        act('Change what they learn', (g) => setHintRole(g, which, role, enabledRoles(), secureRng));
        onClose();
      }}
    >
      <p className="fine dim picker__hint">Whoever really has it is written below. The two players change to go with it, unless you have picked them yourself.</p>
      {which === 'librarian' && (
        <p className="picker__hint">
          <Pill
            active={hint?.role === null}
            onClick={() => {
              act('Change what they learn', setHintNone);
              onClose();
            }}
          >
            There are no Outsiders
          </Pill>
        </p>
      )}
    </RolePicker>
  );
}

/** One of the two players somebody is shown on the first night. */
export function HintPlayerPicker({ which, index, onClose }: { which: PairRole; index: 0 | 1; onClose: () => void }) {
  const game = useGame((g) => g);
  const hint = game.hints?.[which];
  const self = hintSeat(game, which);
  const others = players(game).filter((s) => s.id !== self?.id);
  const real = hint?.role ? others.find((s) => s.role === hint.role) : undefined;
  return (
    <Sheet title="One of the two" onClose={onClose}>
      {hint?.role && (
        <p className="fine dim picker__hint">
          {real ? `${seatName(game, real.id)} is the ${roleName(hint.role)}. The other one is there to confuse.` : `Nobody is the ${roleName(hint.role)}.`}
        </p>
      )}
      <section className="picker">
        <ul>
          {others.map((seat) => (
            <li key={seat.id}>
              <button
                type="button"
                data-team={seat.role ? teamOf(seat.role) : undefined}
                aria-pressed={hint?.targets[index] === seat.id}
                onClick={() => {
                  act('Change who they are shown', (g) => setHintPlayer(g, which, index, seat.id, enabledRoles(), secureRng));
                  onClose();
                }}
              >
                {seat.role && <RoleIcon role={seat.role} line={4.4} />}
                <span className="caps">{seatName(game, seat.id)}</span>
                <small>{hint?.targets[1 - index] === seat.id ? 'The other one' : identity(seat)}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </Sheet>
  );
}
