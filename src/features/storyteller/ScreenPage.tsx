import { useRef, useState } from 'react';
import { setControls, setSettings, useGame, useSettings } from '../../app/store';
import { TRACKS } from '../../audio/tracks';
import { nearestFraction, ringPoint, screenFraction, wrap } from '../../game/ring';
import { CODE_LENGTH, cleanCode } from '../../net/protocol';
import type { LinkStatus } from '../../net/screenLink';
import { Cta, IconButton, Pill, Segments, Switch } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { useSize } from '../../app/hooks';
import { PageTitle } from './PageTitle';
import { Timer } from './DayDock';
import { linkStore, screenLink } from './session';

const STATUS: Record<LinkStatus, string> = {
  idle: 'Not connected',
  connecting: 'Connecting',
  linked: 'Connected',
  retrying: 'Reconnecting',
  notfound: 'No screen is showing that code',
  busy: 'Another storyteller is using that screen',
  closed: 'The public screen was closed',
  offline: 'No internet connection',
};

export function ScreenPage() {
  const { status, code, info } = linkStore.use((l) => l);
  const controls = useSettings((s) => s.controls);
  const showOn = useSettings((s) => s.showOn);
  const connected = status === 'linked' || status === 'retrying' || (status === 'offline' && info !== null);

  return (
    <div className="page grain">
      <PageTitle lines={['Public', 'screen']} note={status === 'linked' ? `Connected to ${code}` : STATUS[status]} />

      {connected ? (
        <>
          {status !== 'linked' && (
            <div className="screen-gone">
              <p>The screen is not answering. If it shows another code by now, enter that one.</p>
              <Pill
                icon="screen"
                onClick={() => {
                  screenLink().disconnect();
                  setSettings({ screenCode: '' });
                }}
              >
                Enter another code
              </Pill>
            </div>
          )}
          <section className="block">
            <h2 className="micro dim">On screen now</h2>
            <Segments
              label="What the screen shows"
              value={controls.scene}
              options={[
                { value: 'auto', label: 'The game' },
                { value: 'guide', label: 'QR code' },
                { value: 'message', label: 'Message' },
                { value: 'blank', label: 'Black' },
              ]}
              onChange={(scene) => setControls({ scene })}
            />
            {controls.scene === 'message' && (
              <input
                className="field"
                aria-label="Message"
                placeholder="Back in ten minutes"
                maxLength={90}
                value={controls.message}
                onChange={(e) => setControls({ message: e.target.value })}
              />
            )}
            <div className="line">
              <Pill icon="bell" onClick={() => setControls({ bell: controls.bell + 1 })}>
                Ring the bell
              </Pill>
              <Timer />
            </div>
          </section>

          <section className="block">
            <h2 className="micro dim">Music</h2>
            {info && !info.sound && <p className="issues">The screen is muted by its browser. Tap or click it once to allow sound.</p>}
            <ul className="tracks">
              {[
                { id: 'auto', name: 'Follow the game' },
                ...(info?.tracks ?? TRACKS.map(({ id, name }) => ({ id, name }))),
                { id: null, name: 'Silence' },
              ].map((track) => (
                <li key={track.id ?? 'none'}>
                  <button type="button" aria-pressed={controls.track === track.id} onClick={() => setControls({ track: track.id })}>
                    <span className="caps">{track.name}</span>
                    {controls.track === track.id && <Icon name={track.id === null ? 'mute' : 'volume'} />}
                  </button>
                </li>
              ))}
            </ul>
            <label className="slider">
              <Icon name="volume" />
              <input type="range" min={0} max={1} step={0.05} value={controls.volume} aria-label="Music volume" onChange={(e) => setControls({ volume: Number(e.target.value) })} />
            </label>
            <p className="fine dim">To play your own songs, open the menu on the screen itself and add files there. They will be listed here.</p>
            <Switch checked={controls.voice} onChange={(voice) => setControls({ voice })} note="Reads out nightfall, morning, deaths and executions.">
              Spoken announcements
            </Switch>
          </section>

          <section className="block">
            <h2 className="micro dim">Cards for woken players</h2>
            <Segments
              label="Where cards appear"
              value={showOn}
              options={[
                { value: 'phone', label: <><Icon name="phone" /> This phone</> },
                { value: 'screen', label: <><Icon name="screen" /> Public screen</> },
              ]}
              onChange={(value) => setSettings({ showOn: value })}
            />
            <p className="fine dim">On the public screen, cards only appear at night while you hold them open, and the picture stays dark.</p>
          </section>

          <Placement />

          <div className="actions">
            <Pill
              icon="close"
              onClick={() => {
                screenLink().disconnect();
                setSettings({ screenCode: '' });
              }}
            >
              Disconnect
            </Pill>
          </div>
        </>
      ) : (
        <>
          <JoinForm key={status === 'idle' ? 'idle' : 'try'} status={status} initial={code} />
          <Placement />
        </>
      )}
    </div>
  );
}

function JoinForm({ status, initial }: { status: LinkStatus; initial: string }) {
  const [code, setCode] = useState(initial);
  const busy = status === 'connecting';
  const join = (value: string) => {
    setSettings({ screenCode: value });
    screenLink().connect(value);
  };
  return (
    <form
      className="join"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === CODE_LENGTH) join(code);
      }}
    >
      <ol className="howto">
        <li>Open this site on the TV, laptop or tablet that everyone can see.</li>
        <li>
          Choose <b>This is the public screen</b>.
        </li>
        <li>Enter the code it shows.</li>
      </ol>
      <label className="join__code">
        <span className="sr-only">Screen code</span>
        <input
          value={code}
          onChange={(e) => {
            const next = cleanCode(e.target.value);
            setCode(next);
            if (next.length === CODE_LENGTH && next !== code) join(next);
          }}
          placeholder="····"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={CODE_LENGTH + 2}
          aria-describedby="join-status"
        />
      </label>
      <p id="join-status" className="micro" role="status" data-bad={status === 'notfound' || status === 'busy' || status === 'offline' ? '' : undefined}>
        {status === 'idle' ? 'Four letters or numbers' : `${STATUS[status]}${busy ? '…' : ''}`}
      </p>
      <Cta icon="screen" disabled={code.length < CODE_LENGTH || busy} onClick={() => join(code)}>
        {busy ? 'Connecting' : <>Connect <em>the screen</em></>}
      </Cta>
    </form>
  );
}

/** Where the real screen stands around the table, with a preview of the result. */
function Placement() {
  const seats = useGame((g) => g.seats);
  const turn = useSettings((s) => s.turn);
  const { screenAt, flip } = useSettings((s) => s.controls);
  const aspect = linkStore.use((l) => l.info?.aspect ?? 16 / 9);
  const [ref, size] = useSize<HTMLDivElement>();
  const dragging = useRef(false);
  const count = Math.max(1, seats.length);
  const half = 1 / (2 * count);
  const snap = (fraction: number) => wrap(Math.round(wrap(fraction) / half) * half);

  if (seats.length < 3) return null;

  const rx = size.width / 2 - 24;
  const ry = size.height / 2 - 24;
  const ready = rx > 0 && ry > 0;
  const marker = ready ? ringPoint(screenAt + turn, rx, ry, 2.3) : { x: 0, y: 0 };
  const dotAt = (i: number) => ringPoint(i / count + turn, rx - 38, ry - 40, 2.3);

  const drag = (e: React.PointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    const at = nearestFraction({ x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 }, rx, ry, 2.3);
    setControls({ screenAt: snap(at - turn) });
  };

  const initials = (i: number) => (seats[i]!.name.trim() || String(i + 1)).slice(0, 2);

  return (
    <section className="block placement">
      <h2 className="micro dim">Where the screen stands</h2>
      <div className="placement__pair">
        <figure>
          <div
            ref={ref}
            className="placement__table"
            onPointerDown={(e) => {
              dragging.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag(e);
            }}
            onPointerMove={(e) => dragging.current && drag(e)}
            onPointerUp={() => (dragging.current = false)}
            onPointerCancel={() => (dragging.current = false)}
          >
            {ready &&
              seats.map((seat, i) => {
                const p = dotAt(i);
                return (
                  <span key={seat.id} className="placement__seat micro" data-empty={seat.kind === 'empty' ? '' : undefined} style={{ transform: `translate(-50%,-50%) translate(${p.x}px,${p.y}px)` }}>
                    {seat.kind === 'empty' ? '' : initials(i)}
                  </span>
                );
              })}
            <span className="placement__screen" style={{ transform: `translate(-50%,-50%) translate(${marker.x}px,${marker.y}px)` }}>
              <Icon name="screen" label="The screen" />
            </span>
          </div>
          <figcaption className="micro dim">Your table</figcaption>
        </figure>
        <figure>
          <div className="placement__preview" style={{ aspectRatio: String(Math.max(0.6, Math.min(1.9, aspect))) }}>
            {seats.map((seat, i) => {
              const p = ringPoint(screenFraction(i, count, screenAt, flip), 40, 36, 2.3);
              return (
                <span key={seat.id} className="micro" data-empty={seat.kind === 'empty' ? '' : undefined} style={{ left: `${50 + p.x}%`, top: `${50 + p.y}%` }}>
                  {seat.kind === 'empty' ? '' : initials(i)}
                </span>
              );
            })}
          </div>
          <figcaption className="micro dim">On the screen</figcaption>
        </figure>
      </div>
      <p className="fine dim">Drag the screen to where it really is. People then see themselves on the screen where they are in the room.</p>
      <div className="line">
        <span className="nudge">
          <IconButton icon="arrow-left" label="Move the screen counterclockwise" onClick={() => setControls({ screenAt: snap(screenAt - half) })} />
          <IconButton icon="arrow" label="Move the screen clockwise" onClick={() => setControls({ screenAt: snap(screenAt + half) })} />
        </span>
        <Pill icon="flip" active={flip} onClick={() => setControls({ flip: !flip })}>
          Mirror
        </Pill>
        <Pill icon="turn" onClick={() => setSettings({ turn: wrap(turn + half) })}>
          Turn my view
        </Pill>
      </div>
    </section>
  );
}
