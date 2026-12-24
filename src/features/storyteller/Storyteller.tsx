import { useEffect, useRef } from 'react';
import { go } from '../../app/router';
import { useThemeColor, useWakeLock } from '../../app/hooks';
import { gameStore, setControls, settingsStore, useGame } from '../../app/store';
import { Icon, type IconName } from '../../ui/Icon';
import { CharactersPage } from './CharactersPage';
import { GrimoirePage, useAutoCover } from './GrimoirePage';
import { GuidePage } from './GuidePage';
import { PlayersPage } from './PlayersPage';
import { ScreenPage } from './ScreenPage';
import { SecretsPage } from './SecretsPage';
import { ScreenRemote, ShowOverlay } from './ShowOverlay';
import { linkStore, openStore, screenLink, startBroadcast, stopShowing, tabStore, type Tab } from './session';
import { tutorialsStore } from './lesson';
import { startTable } from './table';
import { Tutorials } from './Tutorials';

const TABS: Array<{ id: Tab; label: string; icon: IconName }> = [
  { id: 'players', label: 'Players', icon: 'players' },
  { id: 'characters', label: 'Characters', icon: 'token' },
  { id: 'grimoire', label: 'Grimoire', icon: 'ring' },
  { id: 'guide', label: 'Guide', icon: 'qr' },
  { id: 'screen', label: 'Screen', icon: 'screen' },
];

export function Storyteller() {
  const tab = tabStore.use((t) => t);
  const stage = useGame((g) => g.stage);
  const linked = linkStore.use((l) => l.status);
  const teaching = tutorialsStore.use((open) => open);
  // Daylight on the grimoire once the town is awake. Everything else, and everything at night, is black.
  const theme = stage === 'day' && (tab === 'grimoire' || tab === 'characters') ? 'day' : 'night';

  useWakeLock(true);
  useAutoCover();
  useThemeColor(theme === 'day' ? '#e9e9e4' : '#000000');

  useEffect(() => {
    const stop = startBroadcast();
    const { screenCode } = settingsStore.get();
    if (screenCode && linkStore.get().status === 'idle') screenLink().connect(screenCode, true);
    return stop;
  }, []);

  useEffect(startTable, []);

  // A card never outlives the moment it was shown for, and neither does a QR code or a message on the public screen:
  // left up at nightfall it would light the room.
  const phase = useRef(stage);
  useEffect(() => {
    if (phase.current !== stage) setControls({ scene: 'auto' });
    phase.current = stage;
    return stopShowing;
  }, [stage]);

  // Outside the night, moving to another tab covers the characters again.
  useEffect(() => {
    if (gameStore.get().game.stage !== 'night') openStore.set(false);
  }, [tab]);

  useEffect(
    () =>
      gameStore.subscribe(() => {
        const { game } = gameStore.get();
        if (game.stage === 'over') stopShowing();
      }),
    [],
  );

  return (
    <div className="st" data-theme={theme} inert={teaching}>
      <div className="st__view" key={tab}>
        {tab === 'players' && <PlayersPage />}
        {tab === 'characters' && (stage === 'setup' ? <CharactersPage /> : <SecretsPage />)}
        {tab === 'grimoire' && <GrimoirePage />}
        {tab === 'guide' && <GuidePage />}
        {tab === 'screen' && <ScreenPage />}
      </div>
      <ScreenRemote />
      <nav className="tabs" aria-label="Storyteller">
        <button type="button" className="tabs__home" aria-label="Main menu" onClick={() => go('home')}>
          <Icon name="bell" />
        </button>
        {TABS.map(({ id, label, icon }) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => tabStore.set(id)}>
            <Icon name={icon} />
            <span>{label}</span>
            {id === 'screen' && linked !== 'idle' && linked !== 'closed' && <i className="tabs__dot" data-state={linked} aria-label={linked === 'linked' ? 'connected' : 'not connected'} />}
          </button>
        ))}
      </nav>
      <ShowOverlay />
      <Tutorials />
    </div>
  );
}
