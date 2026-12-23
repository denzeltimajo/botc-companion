import { ROLES, TEAMS, TEAM_LABEL } from '../../game/roles';
import type { RoleId } from '../../game/types';
import { Sheet } from '../../ui/Controls';
import { RoleIcon } from '../../ui/Icon';

interface Props {
  title: string;
  value: RoleId | null;
  onPick: (role: RoleId) => void;
  onClose: () => void;
  /** Only offer these. */
  options?: (id: RoleId) => boolean;
  /** A short remark under a character, for example who holds it. */
  note?: (id: RoleId) => string | null;
  children?: React.ReactNode;
}

export function RolePicker({ title, value, onPick, onClose, options = () => true, note, children }: Props) {
  return (
    <Sheet title={title} onClose={onClose}>
      {children}
      {TEAMS.map((team) => {
        const roles = ROLES.filter((r) => r.team === team && options(r.id));
        if (roles.length === 0) return null;
        return (
          <section key={team} className="picker" data-team={team}>
            <h3 className="micro dim">{TEAM_LABEL[team].many}</h3>
            <ul>
              {roles.map((role) => (
                <li key={role.id}>
                  <button type="button" data-team={team} aria-pressed={role.id === value} onClick={() => onPick(role.id)}>
                    <RoleIcon role={role.id} line={4.4} />
                    <span className="caps">{role.name}</span>
                    {note?.(role.id) && <small>{note(role.id)}</small>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </Sheet>
  );
}
