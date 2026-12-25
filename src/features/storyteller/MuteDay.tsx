import type { ReactNode } from 'react';
import { setControls, useGame, usePracticing, useSettings } from '../../app/store';
import { IconButton } from '../../ui/Controls';
import { linkStore } from './session';

/**
 * Silence, one tap away wherever the day's music plays: before the first night, all day long from the moment the screen says
 * wake up, and after the game. The night has music of its own, and without a public screen there is none at all.
 */
export function MuteDay() {
  const practicing = usePracticing();
  const linked = linkStore.use((l) => l.status === 'linked');
  const night = useGame((g) => g.stage === 'night');
  const { muteDay, music } = useSettings((s) => s.controls);
  if (!linked || practicing || night || music.day === null) return null;
  return (
    <IconButton
      icon={muteDay ? 'mute' : 'volume'}
      caption={muteDay ? 'Muted' : 'Mute'}
      label={muteDay ? 'The music is muted. Turn it on again' : 'Mute the music'}
      active={muteDay}
      onClick={() => setControls({ muteDay: !muteDay })}
    />
  );
}

/** What a panel says first. The music's switch is always at the end of that line. */
export const Headline = ({ children, big = false, aside }: { children: ReactNode; big?: boolean; aside?: ReactNode }) => (
  <div className="headline">
    <h2 className={big ? 'display dock__title' : 'caps dock__line'}>{children}</h2>
    <MuteDay />
    {aside}
  </div>
);
