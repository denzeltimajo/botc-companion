import type { CSSProperties, ReactNode } from 'react';
import { ROLES, TEAMS, TEAM_LABEL, linesFor, roleOf, wakesLabel, type Role } from '../../game/roles';
import { STATUS_IDS, isStatus, statusFrom, statusOf, type Status, type StatusId } from '../../game/statuses';
import type { RoleId } from '../../game/types';
import { Icon, RoleIcon, type IconName } from '../../ui/Icon';
import { ExampleBox } from './ExampleBox';
import type { EntryId } from './usePins';

const SIGN: Record<StatusId, IconName> = { 'is-poisoned': 'drop', 'is-drunk': 'dizzy' };

export const EntryIcon = ({ id, line, tint = false }: { id: EntryId; line: number; tint?: boolean }) =>
  isStatus(id) ? <Icon name={SIGN[id]} line={line * 1.3} /> : <RoleIcon role={id} line={line} tint={tint} />;

/** The characters of a guide from the first Townsfolk down to the Demon, whichever set they come from. */
export const inTeams = (listed: readonly RoleId[]): RoleId[] => TEAMS.flatMap((team) => ROLES.filter((r) => r.team === team && listed.includes(r.id)).map((r) => r.id));

/**
 * Paper tinted by team, each character a shade darker than the last, from the first Townsfolk down to the Demon. A status
 * belongs to no team, so its paper has no color.
 */
export function paper(id: EntryId, listed: readonly RoleId[]) {
  if (isStatus(id)) return { 'data-status': '', 'data-theme': 'day' as const, style: { '--shade': `${93 - STATUS_IDS.indexOf(id) * 5}%` } as CSSProperties };
  const { team } = roleOf(id);
  const all = inTeams(listed);
  return {
    'data-team': team,
    'data-theme': team === 'demon' ? ('night' as const) : ('day' as const),
    style: { '--shade': `${(95 - (Math.max(0, all.indexOf(id)) / Math.max(1, all.length - 1)) * 16).toFixed(1)}%` } as CSSProperties,
  };
}

/** The part of a row that is always there: what it is, its name, and what it does in one or two sentences. */
function headOf(id: EntryId, listed: readonly RoleId[]): { kind: string; name: string; called: string; text: string } {
  if (isStatus(id)) {
    const { name, meaning } = statusOf(id, listed);
    return { kind: 'Status', name, called: `the status ${name}`, text: meaning };
  }
  const { name, team, ability } = roleOf(id);
  return { kind: TEAM_LABEL[team].one, name, called: `the ${name}`, text: ability };
}

/**
 * Icon, type, name and ability, side by side as far as the screen allows. A tap anywhere counts. The name is a button
 * as well, for keyboards and screen readers.
 */
export function Head(props: { id: EntryId; listed: readonly RoleId[]; pinned: boolean; onPin: () => void; onTap: () => void; open?: boolean }) {
  const { id, listed, pinned, onPin, onTap, open } = props;
  const { kind, name, called, text } = headOf(id, listed);
  return (
    <div className="role__row" onClick={onTap}>
      <EntryIcon id={id} line={4.2} />
      <div className="role__who">
        <p className="micro">{kind}</p>
        <h3 className="caps">
          <button type="button" {...(open === undefined ? {} : { 'aria-expanded': open, 'aria-controls': `more-${id}` })}>
            {name}
            {open !== undefined && <Icon name="chevron" line={9} />}
          </button>
        </h3>
      </div>
      <p className="role__ability">{text}</p>
      <button
        type="button"
        className="role__pin"
        aria-pressed={pinned}
        aria-label={`${pinned ? 'Unpin' : 'Pin'} ${called}`}
        onClick={(e) => {
          e.stopPropagation();
          onPin();
        }}
      >
        <Icon name="pin" />
      </button>
    </div>
  );
}

interface RowProps {
  id: EntryId;
  /** Everything there is in this guide. */
  listed: readonly RoleId[];
  tips: boolean;
  open: boolean;
  pinned: boolean;
  onToggle: () => void;
  onClose: () => void;
  onPin: () => void;
  /** Goes to something else in the guide. */
  onShow: (id: EntryId) => void;
}

/** One character or status in the list. Everything beyond the first sentences folds out underneath. */
export function Row({ id, listed, tips, open, pinned, onToggle, onClose, onPin, onShow }: RowProps) {
  return (
    <article id={`role-${id}`} className="role" {...paper(id, listed)}>
      <Head id={id} listed={listed} pinned={pinned} onPin={onPin} onTap={onToggle} open={open} />
      {open && (
        <div className="role__more" id={`more-${id}`}>
          {isStatus(id) ? <AboutStatus status={statusOf(id, listed)} tips={tips} /> : <AboutRole role={roleOf(id)} listed={listed} tips={tips} onShow={onShow} />}
          <button type="button" className="micro link" onClick={onClose}>
            Close <Icon name="arrow-up" />
          </button>
        </div>
      )}
    </article>
  );
}

function AboutRole({ role, listed, tips, onShow }: { role: Role; listed: readonly RoleId[]; tips: boolean; onShow: (id: EntryId) => void }): ReactNode {
  const good = role.team === 'townsfolk' || role.team === 'outsider';
  const status = statusFrom(role.id);
  return (
    <>
      <p className="micro role__wakes">
        <Icon name="moon" /> {wakesLabel(role)}
      </p>
      {linesFor(listed, role.how).map((line) => (
        <p key={line}>{line}</p>
      ))}
      {status && (
        <button type="button" className="micro link" onClick={() => onShow(status.id)}>
          <EntryIcon id={status.id} line={5} /> {status.title} <Icon name="arrow-down" />
        </button>
      )}
      {tips && (
        <>
          <List title={role.id === 'drunk' || role.id === 'lunatic' ? 'If it might be you' : `Playing the ${role.name}`} items={linesFor(listed, role.tips.play)} />
          <List title="Pretending to be one" items={linesFor(listed, role.tips.bluff)} />
          <List title={good ? 'When someone claims it' : 'Playing against one'} items={linesFor(listed, role.tips.facing)} />
          <ExampleBox role={role.id} listed={listed} />
        </>
      )}
    </>
  );
}

const AboutStatus = ({ status, tips }: { status: Status; tips: boolean }) => (
  <>
    <List title={status.effect.title} items={status.effect.points} />
    {tips && <List title="How to notice it" items={status.tips} />}
  </>
);

const List = ({ title, items }: { title: string; items: string[] }) =>
  items.length > 0 && (
    <section>
      <h4 className="caps">{title}</h4>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
