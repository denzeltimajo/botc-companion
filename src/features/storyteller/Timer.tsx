import { useState } from 'react';
import { useNow } from '../../app/hooks';
import { setControls, setSettings, useSettings } from '../../app/store';
import { Cta, IconButton, Sheet } from '../../ui/Controls';
import { LONGEST, byMinute, byQuarter, formatTime, secondsOf } from '../../game/time';
import { Icon } from '../../ui/Icon';

type Theme = 'night' | 'day';

/** In minutes. Whoever wants something else sets a time of their own, and finds it next to these from then on. */
const QUICK = [1, 3, 5];
const FIRST_OWN = 7 * 60;

const startTimer = (seconds: number): void => setControls({ timer: { endsAt: Date.now() + seconds * 1000, left: 0 } });

/** Discussion clock, mirrored on the public screen. */
export function Timer({ theme }: { theme: Theme }) {
  const timer = useSettings((s) => s.controls.timer);
  const own = useSettings((s) => s.ownTime);
  const [setting, setSetting] = useState(false);
  const running = timer?.endsAt != null;
  const now = useNow(running);
  if (!timer)
    return (
      <>
        <span className="timer">
          <Icon name="timer" label="Timer" />
          {QUICK.map((minutes) => (
            <button key={minutes} type="button" className="micro" onClick={() => startTimer(minutes * 60)} aria-label={`Start a ${minutes} minute timer`}>
              {minutes} min
            </button>
          ))}
          {own !== null && (
            <button type="button" className="micro" onClick={() => startTimer(own)} aria-label={`Start a timer of ${formatTime(own * 1000)}`}>
              {formatTime(own * 1000)}
            </button>
          )}
          <button type="button" className="micro timer__other" onClick={() => setSetting(true)} aria-label="Set another time">
            {own === null ? 'Other' : <Icon name="pencil" />}
          </button>
        </span>
        {setting && <SetTime theme={theme} onClose={() => setSetting(false)} />}
      </>
    );
  const left = timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - now);
  return (
    <span className="timer" data-done={left === 0 ? '' : undefined}>
      <b className="numeral">{formatTime(left)}</b>
      {left > 0 && (
        <IconButton
          icon={running ? 'pause' : 'play'}
          label={running ? 'Pause timer' : 'Resume timer'}
          onClick={() => setControls({ timer: running ? { endsAt: null, left } : { endsAt: Date.now() + left, left: 0 } })}
        />
      )}
      <IconButton icon="close" label="Clear timer" onClick={() => setControls({ timer: null })} />
    </span>
  );
}

const split = (total: number): [minutes: number, seconds: number] => [Math.floor(total / 60), total % 60];

function SetTime({ theme, onClose }: { theme: Theme; onClose: () => void }) {
  const own = useSettings((s) => s.ownTime);
  // The two numbers as they stand there, which may be 90 seconds as long as somebody is typing.
  const [[minutes, rest], setParts] = useState(() => split(own ?? FIRST_OWN));
  const seconds = secondsOf(minutes, rest);
  const set = (total: number) => setParts(split(total));
  const start = () => {
    if (seconds === 0) return;
    // The others are there anyway.
    if (!QUICK.includes(seconds / 60)) setSettings({ ownTime: seconds });
    startTimer(seconds);
    onClose();
  };
  return (
    <Sheet
      title={
        <>
          Set <em>the timer</em>
        </>
      }
      theme={theme}
      onClose={onClose}
    >
      <div className="stack">
        <div className="dials" onKeyDown={(e) => e.key === 'Enter' && e.target instanceof HTMLInputElement && start()}>
          <Dial
            unit="Minutes"
            text={String(minutes)}
            onType={(n) => setParts([n, rest])}
            onLeave={() => set(seconds)}
            onMore={seconds < LONGEST && (() => set(byMinute(seconds, 1)))}
            onLess={seconds >= 60 && (() => set(byMinute(seconds, -1)))}
          />
          <span className="numeral" aria-hidden="true">
            :
          </span>
          <Dial
            unit="Seconds"
            text={String(rest).padStart(2, '0')}
            onType={(n) => setParts([minutes, n])}
            onLeave={() => set(seconds)}
            onMore={seconds < LONGEST && (() => set(byQuarter(seconds, 1)))}
            onLess={seconds > 0 && (() => set(byQuarter(seconds, -1)))}
          />
        </div>
        <Cta icon="timer" disabled={seconds === 0} onClick={start}>
          Start <em>{formatTime(seconds * 1000)}</em>
        </Cta>
        <p className="fine dim">Your time stays next to 1, 3 and 5 minutes, for the next day.</p>
      </div>
    </Sheet>
  );
}

/** One of the two numbers, with a way up and a way down. Tapped, it can be typed as well. */
function Dial({
  unit,
  text,
  onType,
  onLeave,
  onMore,
  onLess,
}: {
  unit: string;
  text: string;
  onType: (n: number) => void;
  onLeave: () => void;
  onMore: (() => void) | false;
  onLess: (() => void) | false;
}) {
  // What is being typed stays as it is until the field is left, even if it is empty for a moment.
  const [draft, setDraft] = useState<string | null>(null);
  const step = (go: (() => void) | false) => () => {
    setDraft(null);
    if (go) go();
  };
  return (
    <div className="dial" role="group" aria-label={unit}>
      <IconButton icon="plus" label={`More ${unit.toLowerCase()}`} disabled={!onMore} onClick={step(onMore)} />
      <input
        className="numeral"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={unit}
        maxLength={2}
        value={draft ?? text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const digits = e.target.value.replace(/[^0-9]/g, '');
          setDraft(digits);
          onType(Number(digits));
        }}
        onBlur={() => {
          setDraft(null);
          onLeave();
        }}
      />
      <span className="micro dim">{unit}</span>
      <IconButton icon="minus" label={`Fewer ${unit.toLowerCase()}`} disabled={!onLess} onClick={step(onLess)} />
    </div>
  );
}
