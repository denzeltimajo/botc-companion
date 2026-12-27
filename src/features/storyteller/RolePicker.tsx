import { useState } from 'react';
import { usePreset } from '../../app/store';
import { ROLES, TEAMS, teamTitle, type Role } from '../../game/roles';
import type { RoleId } from '../../game/types';
import { Pill, Sheet } from '../../ui/Controls';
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
  /** Characters outside the preset can be had as well, one tap further away. */
  more?: boolean;
  children?: React.ReactNode;
}

export function RolePicker({ title, value, onPick, onClose, options = () => true, note, more = false, children }: Props) {
  const { roles: list } = usePreset();
  const [all, setAll] = useState(false);
  const offered = ROLES.filter((r) => options(r.id));
  const near = offered.filter((r) => list.includes(r.id) || r.id === value);
  // A short list may have nothing to offer here.
  const rest = more || near.length === 0 ? offered.filter((r) => !near.includes(r)) : [];
  const groups = (roles: readonly Role[]) =>
    TEAMS.map((team) => {
      const group = roles.filter((r) => r.team === team);
      if (group.length === 0) return null;
      return (
        <section key={team} className="picker" data-team={team}>
          <h3 className="micro dim">{teamTitle(team, group.length)}</h3>
          <ul>
            {group.map((role) => (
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
    });
  return (
    <Sheet title={title} onClose={onClose}>
      {children}
      {groups(near)}
      {rest.length > 0 &&
        (all || near.length === 0 ? (
          <>
            <h2 className="micro picker__rest">Not in your preset{more && '. Picking one adds it'}</h2>
            {groups(rest)}
          </>
        ) : (
          <p className="picker__hint">
            <Pill icon="plus" onClick={() => setAll(true)}>
              {rest.length} more that are not in your preset
            </Pill>
          </p>
        ))}
    </Sheet>
  );
}
