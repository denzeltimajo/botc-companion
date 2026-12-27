import { useRef, useState } from 'react';
import { setControls, setSettings, useGame, usePreset, useSettings, type Settings } from '../../app/store';
import { nearestFraction, ringPoint, screenFraction, wrap } from '../../game/ring';
import { actOf, and } from '../../game/acts';
import { roleName } from '../../game/roles';
import { ROLE_IDS, TB_IDS } from '../../game/types';
import { CODE_LENGTH, cleanCode } from '../../net/protocol';
import type { LinkStatus } from '../../net/screenLink';
import { Cta, IconButton, Pill, Segments, Sheet, Switch } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { useSize } from '../../app/hooks';
import { Music } from './Music';
import { PageTitle } from './PageTitle';
import { linkStore, screenLink } from './session';
import { Timer } from './Timer';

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
  const pickOn = useSettings((s) => s.pickOn);
  const asked = useSettings((s) => s.asked);
  // It was opened before the app got more characters. Those it does not know would be missing from its cards.
  const { roles } = usePreset();
  const outdated = info !== null && roles.some((id) => ROLE_IDS.indexOf(id) >= (info.characters ?? TB_IDS.length));
  const naming = roles.filter((id) => actOf(id)?.tap).map(roleName);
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
          {outdated && <p className="issues">The page on the screen is an older version of the app, and cannot draw every character of your preset. Reload it there.</p>}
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
            <div className="line line--wrap">
              <Pill icon="bell" onClick={() => setControls({ bell: controls.bell + 1 })}>
                Ring the bell
              </Pill>
              <Timer theme="night" />
            </div>
          </section>

          <Music />

          <section className="block">
            <h2 className="micro dim">End of the day</h2>
            <Switch
              checked={controls.suspense}
              onChange={(suspense) => setControls({ suspense })}
              note="After an execution, the screen waits three heartbeats before it says who has won, or that the game goes on."
            >
              Ask “Is it over?” first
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
              onChange={(value) => setSettings({ showOn: value, asked: true })}
            />
            <p className="fine dim">On the public screen, cards only appear at night, until you hide them again, and the picture stays dark.</p>
            {naming.length > 0 && (
              <>
                <h3 className="micro dim block__more">Choosing a character</h3>
                <Segments
                  label="Where a character is chosen"
                  value={pickOn}
                  options={[
                    { value: 'phone', label: <><Icon name="phone" /> This phone</>, name: 'Choose characters on this phone' },
                    { value: 'screen', label: <><Icon name="screen" /> Public screen</>, name: 'Choose characters on the public screen' },
                  ]}
                  onChange={(value) => setSettings({ pickOn: value })}
                />
                <p className="fine dim">
                  The {and(naming)} {naming.length > 1 ? 'choose' : 'chooses'} from a list of all characters. On your phone they tap one, on the public screen they point at it.
                </p>
              </>
            )}
            <h3 className="micro dim block__more">Closing a card on this phone</h3>
            <Closing />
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
          <section className="block">
            <h2 className="micro dim">Without a screen</h2>
            <p>Woken players look at cards on this phone. How do you close one?</p>
            <Closing />
          </section>
          <Placement />
        </>
      )}
      {status === 'linked' && !asked && <WhereCards />}
    </div>
  );
}

const CLOSING: Record<Settings['closeBy'], string> = {
  slide: 'Slide to the right, as on the lock screen of an old phone. No player does that by accident.',
  hold: 'Keep your finger on it for a moment. No player does that by accident.',
  tap: 'The quickest way. But a player may tap it as well, and then they see the Grimoire.',
};

/** How the storyteller closes a card that a player has looked at on this phone. */
function Closing() {
  const closeBy = useSettings((s) => s.closeBy);
  return (
    <>
      <Segments
        label="How a card on this phone is closed"
        value={closeBy}
        options={[
          { value: 'slide', label: 'Slide', name: 'Slide to close' },
          { value: 'hold', label: 'Hold', name: 'Hold to close' },
          { value: 'tap', label: 'Tap', name: 'Tap to close' },
        ]}
        onChange={(value) => setSettings({ closeBy: value })}
      />
      <p className="fine dim">{CLOSING[closeBy]}</p>
    </>
  );
}

/** Asked once, when there is a screen for the first time. Nobody would look for a switch they do not know about. */
function WhereCards() {
  const answer = (showOn: 'phone' | 'screen') => setSettings({ showOn, asked: true });
  return (
    <Sheet title={<>At night, show cards <em>where?</em></>} onClose={() => setSettings({ asked: true })}>
      <p>A woken player looks at a card, to choose somebody or to learn something.</p>
      <ul className="ways ways--two">
        <li>
          <button type="button" onClick={() => answer('phone')}>
            <Icon name="phone" />
            <span>
              <b>On this phone</b>
              <small>You hold it out to them.</small>
            </span>
            <Icon name="arrow" />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => answer('screen')}>
            <Icon name="screen" />
            <span>
              <b>On the public screen</b>
              <small>They look up while everyone else has their eyes closed.</small>
            </span>
            <Icon name="arrow" />
          </button>
        </li>
      </ul>
      <p className="fine dim">You can switch at any time during the night.</p>
    </Sheet>
  );
}

/** What to type into the browser of a TV: no more than necessary, and broken where it can be read. */
const ADDRESS = `${location.host}${location.pathname}`.replace(/\/(index\.html)?$/, '');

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
        <li>
          On the TV, laptop or tablet that everyone can see, open
          <span className="address">
            {(ADDRESS.match(/[^/]+\/?/g) ?? []).map((part) => (
              <span key={part}>{part}</span>
            ))}
          </span>
        </li>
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
            if (next.length < CODE_LENGTH || next === code) return;
            // The keyboard goes first. On an iPhone, a field that vanishes under it can leave the page out of place.
            e.target.blur();
            join(next);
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
              if (seat.kind === 'empty') return null;
              const p = ringPoint(screenFraction(i, count, screenAt, flip), 40, 36, 2.3);
              return (
                <span key={seat.id} className="micro" style={{ left: `${50 + p.x}%`, top: `${50 + p.y}%` }}>
                  {initials(i)}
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
