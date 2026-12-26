import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { go } from '../../app/router';
import { useEnlarged, useThemeColor, useWakeLock } from '../../app/hooks';
import { jukebox, videos } from '../../audio';
import type { PublicState } from '../../game/publicState';
import type { ScreenInfo } from '../../net/protocol';
import { ScreenHost, type HostSnapshot } from '../../net/screenHost';
import { Pill } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { Burst, Marquee } from '../../ui/Type';
import { Scene } from './Scene';
import { useScreenSound } from './useScreenSound';
import { useSuspense } from './useSuspense';

const describe = (): ScreenInfo => ({ sound: jukebox.ready, tracks: jukebox.tracks(), videos: videos.report(), aspect: innerWidth / Math.max(1, innerHeight) });

/** Scenes lit like the day. Everything else stays black. */
const isDaylight = (state: PublicState | null): boolean =>
  state !== null && ['wake', 'news', 'day', 'vote', 'execution', 'guide'].includes(state.scene) && !(state.scene === 'guide' && state.cycle === 0);

export function PublicScreen() {
  const [link, setLink] = useState<HostSnapshot>({ status: 'starting', code: '', state: null });
  const [sound, setSound] = useState(jukebox.ready);
  const [menu, setMenu] = useState(false);
  const [video, setVideo] = useState({ visible: false, waiting: false });
  const host = useRef<ScreenHost | null>(null);
  const room = useRef<HTMLDivElement>(null);
  const { status, code } = link;
  const state = useSuspense(link.state);
  const daylight = isDaylight(state);
  const enlarged = useEnlarged();

  useWakeLock(true);
  useScreenSound(state);
  useThemeColor(daylight ? '#e9e9e4' : '#000000');

  useEffect(() => {
    const connection = new ScreenHost(setLink, describe());
    host.current = connection;
    connection.start();
    const refresh = () => connection.setInfo(describe());
    addEventListener('resize', refresh);
    return () => {
      removeEventListener('resize', refresh);
      connection.stop();
      host.current = null;
    };
  }, []);

  // YouTube's player may only be heard while it can be seen, so the picture makes room for it.
  useEffect(() => {
    videos.onChange = () => {
      const { visible, waiting } = videos;
      setVideo((v) => (v.visible === visible && v.waiting === waiting ? v : { visible, waiting }));
      host.current?.setInfo(describe());
    };
    videos.attach(room.current);
    return () => {
      videos.onChange = () => undefined;
      videos.attach(null);
    };
  }, []);

  // Browsers keep a page silent until someone touches it. Any tap or key will do.
  useEffect(() => {
    const unlock = async () => {
      videos.nudge();
      if (await jukebox.unlock()) {
        setSound(true);
        host.current?.setInfo(describe());
      }
    };
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', unlock);
    return () => {
      removeEventListener('pointerdown', unlock);
      removeEventListener('keydown', unlock);
    };
  }, []);

  const addMusic = (files: FileList | null) => {
    if (!files?.length) return;
    jukebox.addFiles(files);
    host.current?.setInfo(describe());
  };

  return (
    <main
      className="screen grain"
      data-theme={daylight ? 'day' : 'night'}
      data-scene={state?.scene ?? 'join'}
      data-video={video.visible ? '' : undefined}
      data-enlarged={enlarged > 1 ? '' : undefined}
      style={{ '--enlarged': enlarged } as CSSProperties}
    >
      <div className="screen__stage">{state ? <Scene state={state} /> : <Join link={link} />}</div>

      {/* Always in the same place, because a player that is moved starts all over. */}
      <div className="screen__video" ref={room} />
      {video.visible && video.waiting && (
        <p className="screen__tap micro" role="status">
          Tap the video once to start the music
        </p>
      )}

      {state?.practice && <p className="screen__practice micro">Practice</p>}

      {state && status === 'lost' && (
        <p className="screen__lost micro" role="status">
          Storyteller disconnected. Code <b>{code}</b>
        </p>
      )}

      <div className="screen__menu" data-open={menu ? '' : undefined}>
        {menu && (
          <div className="screen__panel">
            <Pill icon={sound ? 'volume' : 'mute'} disabled={sound}>
              {sound ? 'Sound is on' : 'Tap for sound'}
            </Pill>
            <label className="pill micro">
              <Icon name="music" />
              <span>Add songs</span>
              <input type="file" accept="audio/*" multiple className="sr-only" onChange={(e) => addMusic(e.target.files)} />
            </label>
            {document.fullscreenEnabled && (
              <Pill icon="expand" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}>
                Full screen
              </Pill>
            )}
            <Pill icon="turn" onClick={() => host.current?.renew()}>
              New code
            </Pill>
            <Pill icon="door" onClick={() => go('home')}>
              Leave
            </Pill>
          </div>
        )}
        <button type="button" className="icon-button" aria-label={menu ? 'Close menu' : 'Screen menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <Icon name={menu ? 'close' : 'bell'} />
        </button>
      </div>
    </main>
  );
}

function Join({ link }: { link: HostSnapshot }) {
  const { status, code } = link;
  const problem = status === 'offline' ? 'No internet connection. Still trying.' : status === 'unsupported' ? 'This browser cannot connect to other devices. Try Chrome, Edge, Safari or Firefox.' : null;
  return (
    <div className="joinup">
      <Burst className="joinup__burst" rays={28} />
      <header>
        <h1 className="display">
          Public <span>screen</span>
        </h1>
        <p className="caps">
          On the storyteller’s phone, open <em>Screen</em> and enter
        </p>
      </header>
      <p className="joinup__code numeral" aria-label={`Code ${[...code].join(' ')}`} data-wait={status === 'starting' || status === 'offline' ? '' : undefined}>
        {[...(code || '····')].map((letter, i) => (
          <span key={i} aria-hidden="true">
            {letter}
          </span>
        ))}
      </p>
      <p className="joinup__status micro" role="status">
        {problem ?? (status === 'starting' ? 'Getting ready' : status === 'linked' ? 'Connected. Waiting for the first picture' : 'Waiting for the storyteller')}
      </p>
      <Marquee items={['Dim the lights', 'Pour the drinks', 'Pick a storyteller', 'Trust nobody']} />
    </div>
  );
}
