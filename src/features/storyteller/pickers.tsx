import { act, enabledRoles, listRole, useGame } from '../../app/store';
import { setBelief, setBluff, setHerring } from '../../game/game';
import { secureRng } from '../../game/random';
import { alignmentOf, teamOf } from '../../game/roles';
import { players, seatById, seatName } from '../../game/seating';
import { bluffChoices } from '../../game/setup';
import { Sheet } from '../../ui/Controls';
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
