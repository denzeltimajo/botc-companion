import { useEffect, useRef } from 'react';
import { beforeStore, gameBefore, goBack, useGame } from '../../app/store';
import { Cta, Pill } from '../../ui/Controls';
import { tabStore } from './session';

/** For whoever has started the next game by accident. It goes away once players may look at their new characters. */
export function WayBack({ small = false }: { small?: boolean }) {
  const game = useGame((g) => g);
  const before = beforeStore.use((b) => b);
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // On a phone that lies on its side, the buttons at the bottom would be in front of it.
    place.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  if (!gameBefore(game, before)) return null;
  const go = () => {
    goBack();
    tabStore.set('grimoire');
  };
  return small ? (
    <Pill icon="undo" onClick={go}>
      Back to the last game
    </Pill>
  ) : (
    <div className="wayback" ref={place}>
      <Cta quiet icon="undo" onClick={go}>
        Back to <em>the last game</em>
      </Cta>
    </div>
  );
}
