import { useEffect, useRef } from 'react';
import { go } from '../../app/router';
import { useBackInPlace, useThemeColor, useWakeLock } from '../../app/hooks';
import { asideStore, endPractice, gameStore, setControls, settingsStore, useGame } from '../../app/store';
import { mayLook } from '../../game/claims';
import { currentStep } from '../../game/game';
import { practiceHint } from '../../game/practice';
import { players } from '../../game/seating';
import { MIN_PLAYERS } from '../../game/setup';
import { Pill } from '../../ui/Controls';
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
import { leavePractice } from './practice';
import { openTable, startTable } from './table';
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
  const aside = asideStore.use((a) => a);
  // Daylight on the grimoire once the town is awake. Everything else, and everything at night, is black.
  const theme = stage === 'day' && (tab === 'grimoire' || tab === 'characters') ? 'day' : 'night';

  useWakeLock(true);
  useBackInPlace();
  useAutoCover();
  // While practicing, the bar at the top is ink by day and paper at night.
  useThemeColor(aside ? (stage === 'day' ? '#000000' : '#ffffff') : theme === 'day' ? '#e9e9e4' : '#000000');

  useEffect(() => {
    const stop = startBroadcast();
    const { screenCode } = settingsStore.get();
    if (screenCode && linkStore.get().status === 'idle') screenLink().connect(screenCode, true);
    return stop;
  }, []);

  useEffect(startTable, []);

  // Once players may look, the public screen shows the code for that. The general guide would be the wrong one now.
  const waiting = useGame((g) => g.stage === 'setup' && players(g).length >= MIN_PLAYERS && mayLook(g));
  useEffect(() => {
    if (waiting && linked === 'linked') openTable();
  }, [waiting, linked]);

  // A card never outlives the moment it was shown for, and neither does a QR code or a message on the public screen:
  // left up at nightfall it would light the room. The same goes for the day's timer, which would ring in the dark.
  const realStage = aside?.game.stage ?? stage;
  const phase = useRef(realStage);
  useEffect(() => {
    if (phase.current !== realStage) setControls({ scene: 'auto', timer: null });
    phase.current = realStage;
  }, [realStage]);
  useEffect(() => stopShowing, [stage]);

  // A practice game ends with the page it is on.
  useEffect(() => endPractice, []);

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

  if (aside)
    return (
      <div className="st" data-theme={stage === 'day' ? 'day' : 'night'}>
        <PracticeBar />
        <div className="st__view">
          <GrimoirePage />
        </div>
        <ShowOverlay />
      </div>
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
        <button type="button" className="tabs__home" aria-label="Front page" onClick={() => go('home')}>
          <Icon name="home" />
          <span>Home</span>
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

/** In place of the tabs: there is nothing to set up, and nobody to show it to. */
function PracticeBar() {
  const game = useGame((g) => g);
  return (
    <header className="practice">
      <p role="status">
        <b className="micro">Practice</b>
        {practiceHint(game, game.stage === 'night' ? currentStep(game) : null)}
      </p>
      <Pill icon="close" onClick={leavePractice}>
        Leave
      </Pill>
    </header>
  );
}
