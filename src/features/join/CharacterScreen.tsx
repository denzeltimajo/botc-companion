import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useThemeColor } from '../../app/hooks';
import { TEAM_LABEL, isEvilTeam, roleOf } from '../../game/roles';
import type { RoleId } from '../../game/types';
import { RoleIcon } from '../../ui/Icon';
import { fitName } from '../../ui/PlayerCard';

/** A second tap on "Show my character" must not sweep it away before anyone has read it. */
const SETTLE_MS = 900;

/**
 * Who you are, and nothing else. The same white screen for every character, so its color never tells the neighbors
 * which side you are on. The page before it explains that a tap moves on.
 */
export function CharacterScreen({ role, onDone }: { role: RoleId; onDone: () => void }) {
  const shownAt = useRef(performance.now());
  const done = useRef(onDone);
  done.current = onDone;
  const { name, team } = roleOf(role);
  const side = isEvilTeam(team) ? 'Evil' : 'Good';
  useThemeColor('#ffffff');

  // Never left on a phone that was put away or handed on.
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') done.current();
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  return createPortal(
    <button
      type="button"
      className="whoami"
      autoFocus
      aria-label={`${name}. ${TEAM_LABEL[team].one}. ${side}. Tap to go on.`}
      onClick={() => {
        if (performance.now() - shownAt.current > SETTLE_MS) onDone();
      }}
    >
      <RoleIcon role={role} line={2.6} />
      <span className="display whoami__name" style={fitName(name)}>
        {name}
      </span>
      <span className="caps">{TEAM_LABEL[team].one}</span>
      <span className="caps">
        <em>{side}</em>
      </span>
    </button>,
    document.body,
  );
}
