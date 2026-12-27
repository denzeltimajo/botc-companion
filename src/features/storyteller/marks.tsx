import { tokenLabel } from '../../game/effects';
import { alignmentOf, roleName } from '../../game/roles';
import { isMistaken } from '../../game/seating';
import type { RoleId, Seat, Token, TokenKind } from '../../game/types';
import { Icon, RoleIcon, type IconName } from '../../ui/Icon';

const MARK_ICON: Partial<Record<TokenKind, IconName>> = {
  poisoned: 'drop',
  protected: 'shield',
  herring: 'fish',
  master: 'bow',
  executed: 'blade',
  spent: 'spent',
  custom: 'note',
  drunk: 'dizzy',
  safe: 'shield',
};

/** Reminder token drawing. Without one of its own, it is the character it comes from. For the pairs, struck through for the decoy. */
export function MarkIcon({ token }: { token: Pick<Token, 'kind' | 'source'> }) {
  const icon = MARK_ICON[token.kind];
  if (icon) return <Icon name={icon} />;
  if (token.kind === 'newdemon') return <Icon name="turn" />;
  return token.source ? <RoleIcon role={token.source} /> : <Icon name="token" />;
}

export const markTitle = (token: Token): string => {
  const source = token.source && ['wrong', 'townsfolk', 'outsider', 'minion', 'spent', 'drunk', 'safe', 'pardoned'].includes(token.kind) ? ` (${roleName(token.source)})` : '';
  return `${tokenLabel(token)}${source}${token.void ? ', no effect' : ''}`;
};

/** Who a player really is, in a few words. */
export const identity = (seat: Seat): string => {
  if (!seat.role) return 'No character';
  const name = roleName(seat.role);
  if (isMistaken(seat) && seat.believes) return `${name}, thinks ${roleName(seat.believes)}`;
  return seat.turned && seat.turned !== alignmentOf(seat.role) ? `${name}, now ${seat.turned}` : name;
};

export function RoleChip({ role, onClick, children }: { role: RoleId | null; onClick?: () => void; children?: React.ReactNode }) {
  const inner = (
    <>
      {role ? <RoleIcon role={role} line={4.6} tint /> : <Icon name="help" />}
      <span className="caps">{children ?? (role ? roleName(role) : 'Choose')}</span>
      {onClick && <Icon name="pencil" className="chip__edit" />}
    </>
  );
  return onClick ? (
    <button type="button" className="chip" onClick={onClick}>
      {inner}
    </button>
  ) : (
    <span className="chip">{inner}</span>
  );
}

/** A row of names to pick from. */
export function NamePills({ ids, value, name, onPick, label }: { ids: string[]; value: string | null; name: (id: string) => string; onPick: (id: string) => void; label: string }) {
  return (
    <div className="names" role="group" aria-label={label}>
      {ids.map((id) => (
        <button key={id} type="button" className="pill micro" aria-pressed={id === value} onClick={() => onPick(id)}>
          {name(id)}
        </button>
      ))}
    </div>
  );
}
