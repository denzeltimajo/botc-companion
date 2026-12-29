import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useReady } from '../../app/hooks';
import { ownWords } from '../../game/alone';
import type { GuideConfig } from '../../game/guideLink';
import { TEAM_LABEL, isEvilTeam, roleOf } from '../../game/roles';
import type { RoleId } from '../../game/types';
import { Icon, RoleIcon } from '../../ui/Icon';

/** On a first look the button waits, so that a second tap on "Show my character" cannot sweep it away unread. */
const FIRST_LOOK_MS = 1000;

interface Props {
  role: RoleId;
  /** The look after scanning. Looking again from the guide can be closed at once. */
  first: boolean;
  /** What is in the players' guide, and whether it gives advice. */
  guide: GuideConfig;
  onDone: () => void;
}

/**
 * Who you are, what you can do, and a button to close it. A tap on what you can do brings up the rest of what the guide has to
 * say. Small, thin and white on black, whatever the character: easy to read in your own hand, while a neighbor who happens to
 * look over sees neither a name nor a drawing, and no color that tells which side you are on.
 */
export function CharacterScreen({ role, first, guide, onDone }: Props) {
  const ready = useReady(first ? FIRST_LOOK_MS : 0);
  const page = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const [open, setOpen] = useState(false);
  const { name, team, ability } = roleOf(role);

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
      <div className="whoami__page">
        <div className="whoami__who">
          <RoleIcon role={role} line={3.6} />
          <p className="caps whoami__name">{name}</p>
          <p className="caps">{TEAM_LABEL[team].one}</p>
          <p className="caps">
            <em>{isEvilTeam(team) ? 'Evil' : 'Good'}</em>
          </p>
        </div>
        <button type="button" className="whoami__what" aria-expanded={open} aria-controls="whoami-more" onClick={() => setOpen(!open)}>
          {ability} <Icon name="chevron" line={9} />
        </button>
        {open && <More role={role} name={name} guide={guide} />}
      </div>
      <button type="button" className="whoami__close caps" disabled={!ready} onClick={onDone}>
        Close
      </button>
    </div>,
    document.body,
  );
}

function More({ role, name, guide }: { role: RoleId; name: string; guide: GuideConfig }) {
  const { wakes, how, play } = ownWords(role, guide.roles);
  return (
    <div className="whoami__more" id="whoami-more">
      <p className="micro">
        <Icon name="moon" /> {wakes}
      </p>
      {how.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {guide.tips && play.length > 0 && (
        <section>
          <h2 className="caps">Playing the {name}</h2>
          <ul>
            {play.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
