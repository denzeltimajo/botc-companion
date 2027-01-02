import { act, enabledRoles, listRole, useGame } from '../../app/store';
import { setBelief, setBluff, setHerring, settleSecrets } from '../../game/game';
import { hintSeat, setHintNone, setHintPlayer, setHintRole } from '../../game/hints';
import { canName } from '../../game/night';
import { secureRng } from '../../game/random';
import { PAIRS } from '../../game/readings';
import { isDemon, roleName, teamOf } from '../../game/roles';
import { giftOptions, grandchildren, grandmother, lunaticSeat, setDelusion, setGrandchild, setGrandchildRole } from '../../game/plans';
import { isDupe, isGood, players, seatById, seatName } from '../../game/seating';
import { beliefPool, bluffChoices } from '../../game/setup';
import { ROLE_IDS } from '../../game/types';
import type { PairRole, RoleId } from '../../game/types';
import { Pill, Sheet } from '../../ui/Controls';
import { RoleIcon } from '../../ui/Icon';
import { RolePicker } from './RolePicker';
import { identity } from './marks';

/**
 * Which character a Drunk or a Marionette believes they are. There is only one of each, so none that somebody really is. For a
 * Lunatic, it is any Demon.
 */
export function BeliefPicker({ id, onClose }: { id: string; onClose: () => void }) {
  const game = useGame((g) => g);
  const seat = seatById(game, id);
  const lunatic = seat?.role === 'lunatic';
  const now = seat?.believes ?? null;
  const pool = seat ? beliefPool(game, seat, new Set(ROLE_IDS)) : [];
  const held = players(game).map((s) => s.role);
  return (
    <RolePicker
      title={`${seatName(game, id)} thinks they are the…`}
      value={now}
      options={(role) => role === now || (lunatic ? isDemon(role) : pool.includes(role))}
      note={(role) => (lunatic && held.includes(role) ? 'The real one' : game.stage === 'setup' && game.bluffs.includes(role) ? 'Now one of the Demon’s three' : game.stage === 'setup' && game.gift === role ? 'Now what the Boffin gives the Demon' : null)}
      onClose={onClose}
      onPick={(role) => {
        // They will look it up, and must find it.
        listRole(role);
        act(`Change what the ${seat?.role ? roleName(seat.role) : 'player'} thinks`, (g) => setBelief(g, id, role, enabledRoles(), secureRng));
        onClose();
      }}
    >
      <p className="fine dim picker__hint">{lunatic ? 'Any Demon. If it is the one in the game, they keep believing it for longer.' : `Every ${seat?.role === 'marionette' ? 'good character' : 'Townsfolk'} that nobody really is.`}</p>
    </RolePicker>
  );
}

/** What the Demon can do as well, thanks to the Boffin. */
export function GiftPicker({ onClose }: { onClose: () => void }) {
  const game = useGame((g) => g);
  const pool = giftOptions(game, enabledRoles());
  return (
    <RolePicker
      title="The Demon also has the ability of the…"
      value={game.gift ?? null}
      options={(role) => role === game.gift || pool.includes(role)}
      note={(role) => (game.stage === 'setup' && game.bluffs.includes(role) ? 'Also one of the Demon’s three' : null)}
      onClose={onClose}
      onPick={(role) => {
        act('Change what the Demon can do', (g) => {
          g.gift = role;
          if (g.stage === 'setup') settleSecrets(g, enabledRoles(), secureRng);
        });
        onClose();
      }}
    >
      <p className="fine dim picker__hint">Any good character that nobody has.</p>
    </RolePicker>
  );
}

/** What a Philosopher has chosen, entered by hand. */
export function AbilityPicker({ title, value, onPick, onClose }: { title: string; value: RoleId | null; onPick: (role: RoleId) => void; onClose: () => void }) {
  const game = useGame((g) => g);
  const holder = (role: RoleId) => players(game).find((s) => s.role === role);
  return (
    <RolePicker title={title} value={value} options={(role) => canName({ good: true }, role)} note={(role) => (holder(role) ? seatName(game, holder(role)!.id) : null)} onClose={onClose} onPick={onPick}>
      <p className="fine dim picker__hint">Whoever really is that character is drunk from then on.</p>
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
  const good = players(game).filter(isGood);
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

/** Whose Grandmother it is. */
export function GrandchildPicker({ onClose }: { onClose: () => void }) {
  const game = useGame((g) => g);
  return (
    <SeatPicker
      title="The grandchild"
      hint={isDupe(grandmother(game) ?? players(game)[0]!) ? 'They only think that they are the Grandmother, so it can be anybody.' : 'Any good player. They are not told.'}
      ids={grandchildren(game).map((s) => s.id)}
      value={game.grandchild?.seat ?? null}
      onClose={onClose}
      onPick={(id) => {
        act('Change the grandchild', (g) => setGrandchild(g, id, enabledRoles(), secureRng));
        onClose();
      }}
    />
  );
}

/** Which character a Drunk who thinks they are the Grandmother is shown. */
export function GrandchildRolePicker({ onClose }: { onClose: () => void }) {
  const game = useGame((g) => g);
  return (
    <RolePicker
      title="Their grandchild is the…"
      value={game.grandchild?.role ?? null}
      options={(role) => teamOf(role) === 'townsfolk' || teamOf(role) === 'outsider'}
      onClose={onClose}
      onPick={(role) => {
        act('Change what they learn', (g) => setGrandchildRole(g, role));
        onClose();
      }}
    />
  );
}

/** One of the players a Lunatic takes for their Minions. */
export function FakeMinionPicker({ index, onClose }: { index: number; onClose: () => void }) {
  const game = useGame((g) => g);
  const self = lunaticSeat(game)?.id;
  return (
    <SeatPicker
      title="Their Minion"
      hint="Anybody at all, even the real Demon."
      ids={players(game).flatMap((s) => (s.id === self ? [] : [s.id]))}
      value={game.delusion?.minions[index] ?? null}
      onClose={onClose}
      onPick={(id) => {
        act('Change what the Lunatic is told', (g) => setDelusion(g, 'minions', index, id));
        onClose();
      }}
    />
  );
}

/** One of the three characters a Lunatic thinks they could claim. */
export function FakeBluffPicker({ index, onClose }: { index: number; onClose: () => void }) {
  const game = useGame((g) => g);
  const held = players(game).map((s) => s.role);
  return (
    <RolePicker
      title="Safe to claim, they think"
      value={game.delusion?.bluffs[index] ?? null}
      options={(role) => ['townsfolk', 'outsider'].includes(teamOf(role)) && role !== 'drunk' && role !== 'lunatic'}
      note={(role) => (held.includes(role) ? 'Somebody has it' : game.bluffs.includes(role) ? 'One of the Demon’s three' : null)}
      onClose={onClose}
      onPick={(role) => {
        act('Change what the Lunatic is told', (g) => setDelusion(g, 'bluffs', index, role));
        onClose();
      }}
    >
      <p className="fine dim picker__hint">Any good character. If somebody has it, the Lunatic finds out sooner.</p>
    </RolePicker>
  );
}

/** One of the players, with who they are. */
function SeatPicker(props: { title: string; hint: string; ids: string[]; value: string | null; onPick: (id: string) => void; onClose: () => void }) {
  const game = useGame((g) => g);
  return (
    <Sheet title={props.title} onClose={props.onClose}>
      <p className="fine dim picker__hint">{props.hint}</p>
      <section className="picker">
        <ul>
          {props.ids.map((id) => {
            const seat = seatById(game, id)!;
            return (
              <li key={id}>
                <button type="button" data-team={seat.role ? teamOf(seat.role) : undefined} aria-pressed={props.value === id} onClick={() => props.onPick(id)}>
                  {seat.role && <RoleIcon role={seat.role} line={4.4} />}
                  <span className="caps">{seatName(game, id)}</span>
                  <small>{identity(seat)}</small>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </Sheet>
  );
}
