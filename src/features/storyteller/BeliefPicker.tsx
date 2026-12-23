import { act, listRole, useGame } from '../../app/store';
import { teamOf } from '../../game/roles';
import { players, seatById, seatName } from '../../game/seating';
import { RolePicker } from './RolePicker';

/** Which Townsfolk a Drunk believes they are. */
export function BeliefPicker({ id, onClose }: { id: string; onClose: () => void }) {
  const game = useGame((g) => g);
  return (
    <RolePicker
      title={`${seatName(game, id)} thinks they are the…`}
      value={seatById(game, id)?.believes ?? null}
      options={(role) => teamOf(role) === 'townsfolk'}
      note={(role) => {
        const holder = players(game).find((s) => s.role === role);
        return holder ? `${seatName(game, holder.id)} really is` : null;
      }}
      onClose={onClose}
      onPick={(role) => {
        listRole(role);
        act('Change belief', (g) => void (seatById(g, id)!.believes = role));
        onClose();
      }}
    />
  );
}
