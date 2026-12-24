import type { CSSProperties } from 'react';
import { ROLES, TEAM_LABEL, wakesLabel, type Role } from '../../game/roles';
import { Icon, RoleIcon } from '../../ui/Icon';
import { ExampleBox } from './ExampleBox';

/** Paper tinted by team, each character a shade darker than the last, from the first Townsfolk down to the Demon. */
export const paper = (role: Role) => ({
  'data-team': role.team,
  'data-theme': role.team === 'demon' ? ('night' as const) : ('day' as const),
  style: { '--shade': `${(95 - (ROLES.indexOf(role) / (ROLES.length - 1)) * 16).toFixed(1)}%` } as CSSProperties,
});

/**
 * Icon, type, name and ability, side by side as far as the screen allows. A tap anywhere counts. The name is a button
 * as well, for keyboards and screen readers.
 */
export function RoleLine(props: { role: Role; pinned: boolean; onPin: () => void; onTap: () => void; open?: boolean }) {
  const { role, pinned, onPin, onTap, open } = props;
  return (
    <div className="role__row" onClick={onTap}>
      <RoleIcon role={role.id} line={4.2} />
      <div className="role__who">
        <p className="micro">{TEAM_LABEL[role.team].one}</p>
        <h3 className="caps">
          <button type="button" {...(open === undefined ? {} : { 'aria-expanded': open, 'aria-controls': `more-${role.id}` })}>
            {role.name}
            {open !== undefined && <Icon name="chevron" line={9} />}
          </button>
        </h3>
      </div>
      <p className="role__ability">{role.ability}</p>
      <button
        type="button"
        className="role__pin"
        aria-pressed={pinned}
        aria-label={`${pinned ? 'Unpin' : 'Pin'} the ${role.name}`}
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

/** One character in the list. Everything beyond the ability folds out underneath. */
export function RoleRow(props: { role: Role; tips: boolean; open: boolean; pinned: boolean; onToggle: () => void; onClose: () => void; onPin: () => void }) {
  const { role, tips, open, pinned, onToggle, onClose, onPin } = props;
  const good = role.team === 'townsfolk' || role.team === 'outsider';
  return (
    <article id={`role-${role.id}`} className="role" {...paper(role)}>
      <RoleLine role={role} pinned={pinned} onPin={onPin} onTap={onToggle} open={open} />
      {open && (
        <div className="role__more" id={`more-${role.id}`}>
          <p className="micro role__wakes">
            <Icon name="moon" /> {wakesLabel(role)}
          </p>
          {role.how.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {role.effect && <List title={role.effect.title} items={role.effect.points} />}
          {tips && (
            <>
              <List title={role.id === 'drunk' ? 'If it might be you' : `Playing the ${role.name}`} items={role.tips.play} />
              {role.tips.bluff && <List title="Pretending to be one" items={role.tips.bluff} />}
              <List title={good ? 'When someone claims it' : 'Playing against one'} items={role.tips.facing} />
              <ExampleBox role={role.id} />
            </>
          )}
          <button type="button" className="micro link" onClick={onClose}>
            Close <Icon name="arrow-up" />
          </button>
        </div>
      )}
    </article>
  );
}

const List = ({ title, items }: { title: string; items: string[] }) => (
  <section>
    <h4 className="caps">{title}</h4>
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  </section>
);
