import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useReady } from '../../app/hooks';
import { TEAM_LABEL, isEvilTeam, roleOf } from '../../game/roles';
import type { RoleId } from '../../game/types';
import { RoleIcon } from '../../ui/Icon';

/** On a first look the button waits, so that a second tap on "Show my character" cannot sweep it away unread. */
const FIRST_LOOK_MS = 1000;

/**
 * Who you are, and a button to close it. Small, thin and white on black, whatever the character: easy to read in your own hand,
 * while a neighbor who happens to look over sees neither a name nor a drawing, and no color that tells which side you are on.
 * `first` is the look after scanning. Looking again from the guide can be closed at once.
 */
export function CharacterScreen({ role, first, onDone }: { role: RoleId; first: boolean; onDone: () => void }) {
  const ready = useReady(first ? FIRST_LOOK_MS : 0);
  const page = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const { name, team } = roleOf(role);

  useEffect(() => page.current?.focus(), []);

  // Never left on a phone that was put away or handed on.
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') done.current();
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  return createPortal(
    <div
      ref={page}
      className="whoami"
      role="dialog"
      aria-modal="true"
      aria-label="Your character"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && ready) onDone();
      }}
    >
      <div className="whoami__who">
        <RoleIcon role={role} line={3.6} />
        <p className="caps whoami__name">{name}</p>
        <p className="caps">{TEAM_LABEL[team].one}</p>
        <p className="caps">
          <em>{isEvilTeam(team) ? 'Evil' : 'Good'}</em>
        </p>
      </div>
      <button type="button" className="whoami__close caps" disabled={!ready} onClick={onDone}>
        Close
      </button>
    </div>,
    document.body,
  );
}
