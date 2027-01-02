import { teamOf } from '../game/roles';
import type { RoleId } from '../game/types';

const files = import.meta.glob<string>('../icons/*/*.svg', { query: '?raw', import: 'default', eager: true });

/** Drawing instructions only. The wrapper sets size, colour and line weight. */
const shapes = new Map<string, string>(
  Object.entries(files).map(([path, svg]) => [
    path.replace('../icons/', '').replace('.svg', ''),
    svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, ''),
  ]),
);

interface Props {
  className?: string;
  /** Line weight on a 96 unit grid. Thin for large drawings, heavier for small ones. */
  line?: number;
  label?: string;
}

function Drawing({ id, className, line, label, team }: Props & { id: string; team?: string }) {
  return (
    <svg
      viewBox="0 0 96 96"
      className={`icon ${className ?? ''}`}
      style={line === undefined ? undefined : ({ '--line': line } as React.CSSProperties)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-team={team}
      dangerouslySetInnerHTML={{ __html: shapes.get(id) ?? '' }}
    />
  );
}

export type IconName =
  | 'arrow' | 'arrow-corner' | 'arrow-down' | 'arrow-left' | 'arrow-up' | 'bell' | 'blade' | 'bow' | 'bulb' | 'check'
  | 'chevron' | 'close' | 'copy' | 'dawn' | 'dead' | 'dice' | 'dizzy' | 'door' | 'drop' | 'eraser' | 'expand' | 'eye'
  | 'eye-closed' | 'fish' | 'flip' | 'gap' | 'ghost' | 'grip' | 'hand' | 'helmet' | 'help' | 'home' | 'hood'
  | 'import' | 'keyboard' | 'list' | 'lock' | 'mafia' | 'minus' | 'moon' | 'music' | 'mute' | 'note' | 'notepad' | 'numbers' | 'pause' | 'pencil'
  | 'person' | 'phone' | 'pilgrim' | 'pin' | 'play' | 'players' | 'plus' | 'point' | 'qr' | 'reveal' | 'ring'
  | 'screen' | 'search' | 'share' | 'shield' | 'skull' | 'slides' | 'speech' | 'spent' | 'stop' | 'sun' | 'sword' | 'timer'
  | 'token' | 'tower' | 'trash' | 'turn' | 'undo' | 'voice' | 'volume' | 'wolf';

export const Icon = ({ name, ...rest }: Props & { name: IconName }) => <Drawing id={`ui/${name}`} {...rest} />;

/**
 * A character's drawing. `tint` colors it by team, for the storyteller's own pages and the players' guide. Never for
 * anything that shows a player who they are: from across the table, the color alone would give their side away.
 */
export const RoleIcon = ({ role, tint, className, ...rest }: Props & { role: RoleId; tint?: boolean }) => (
  <Drawing id={`roles/${role}`} className={`${tint ? 'tint ' : ''}${className ?? ''}`} {...(tint ? { team: teamOf(role) } : {})} {...rest} />
);
