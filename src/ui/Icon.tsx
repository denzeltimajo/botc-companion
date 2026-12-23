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

function Drawing({ id, className, line, label }: Props & { id: string }) {
  return (
    <svg
      viewBox="0 0 96 96"
      className={`icon ${className ?? ''}`}
      style={line === undefined ? undefined : ({ '--line': line } as React.CSSProperties)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: shapes.get(id) ?? '' }}
    />
  );
}

export type IconName =
  | 'arrow' | 'arrow-corner' | 'arrow-down' | 'arrow-left' | 'arrow-up' | 'bell' | 'blade' | 'bow' | 'chair' | 'check'
  | 'chevron' | 'close' | 'copy' | 'dawn' | 'dead' | 'dice' | 'door' | 'drop' | 'expand' | 'eye' | 'eye-closed' | 'fish'
  | 'flip' | 'grip' | 'hand' | 'help' | 'lock' | 'minus' | 'moon' | 'music' | 'mute' | 'note' | 'pause' | 'pencil'
  | 'phone' | 'play' | 'players' | 'plus' | 'point' | 'qr' | 'reveal' | 'ring' | 'screen' | 'search' | 'share' | 'shield'
  | 'spent' | 'stop' | 'sun' | 'timer' | 'token' | 'trash' | 'turn' | 'undo' | 'voice' | 'volume';

export const Icon = ({ name, ...rest }: Props & { name: IconName }) => <Drawing id={`ui/${name}`} {...rest} />;
export const RoleIcon = ({ role, ...rest }: Props & { role: RoleId }) => <Drawing id={`roles/${role}`} {...rest} />;
