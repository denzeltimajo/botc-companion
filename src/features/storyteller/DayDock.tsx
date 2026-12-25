import { useEffect, useRef, useState } from 'react';
import { act, createStore, enabledRoles, setControls, setSettings, settingsStore, useGame, usePracticing, useSettings } from '../../app/store';
import { useNow, useReady } from '../../app/hooks';
import {
  butlerNote,
  checkWin,
  closeVote,
  countBy,
  executionNote,
  goOn,
  hasNominated,
  nominationVerdict,
  onTheBlock,
  resolveShot,
  setNominee,
  slayerShot,
  startCount,
  toggleVote,
  votesNeeded,
  votesToBlock,
  wasNominated,
} from '../../game/day';
import { announceDeaths, closeDay, endGame, openDay, startNight } from '../../game/game';
import { secureRng } from '../../game/random';
import { alivePlayers, seatById, seatName } from '../../game/seating';
import type { Game } from '../../game/types';
import { Cta, IconButton, Pill, Segments, Whisper } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { formatTime } from '../../ui/time';
import { linkStore } from './session';

/** What the storyteller is in the middle of doing by day. */
export type DayTask =
  | { kind: 'idle' }
  | { kind: 'nominate'; by: string | null }
  | { kind: 'shot'; by: string | null; target: string | null }
  | { kind: 'ending'; pick: string | null };

export const dayTask = createStore<DayTask>({ kind: 'idle' });
const idle = () => dayTask.set({ kind: 'idle' });

/** Taps on the ring while a day task is open. Returns false when the tap should open the seat instead. */
export function tapByDay(game: Game, id: string): boolean {
  const vote = game.day.vote;
  if (vote) {
    if (vote.stage === 'ready') return true;
    act(null, (g) => toggleVote(g, id));
    return true;
  }
  const task = dayTask.get();
  if (task.kind === 'nominate') {
    if (!task.by) dayTask.set({ kind: 'nominate', by: id });
    else {
      act(`${seatName(game, task.by)} nominates ${seatName(game, id)}`, (g) => setNominee(g, task.by, id));
      idle();
    }
    return true;
  }
  if (task.kind === 'shot') {
    if (!task.by) dayTask.set({ ...task, by: id });
    else dayTask.set({ ...task, target: id });
    return true;
  }
  if (task.kind === 'ending') {
    dayTask.set({ kind: 'ending', pick: task.pick === id ? null : id });
    return true;
  }
  return false;
}

export function DayDock() {
  const game = useGame((g) => g);
  const task = dayTask.use((t) => t);
  const suspense = useSettings((s) => s.controls.suspense);
  const { day } = game;
  const found = checkWin(game, { dayOver: day.execution !== null });
  // The storyteller has the last word. Playing on hides this result for the rest of the day.
  const [ignored, setIgnored] = useState<string | null>(null);
  const win = found && found.reason !== ignored ? found : null;

  if (day.morning === 'wake')
    return (
      <Panel>
        <h2 className="display dock__title">Good morning</h2>
        <p className="dim">Ask everyone to open their eyes.{game.cycle === 1 && ' From now on, characters only show while you hold the eye in the corner.'}</p>
        <Whisper idle="Hold to see who died">
          {game.night.deaths.length === 0 ? 'Nobody died in the night.' : `Died in the night: ${list(game, game.night.deaths)}.`}
        </Whisper>
        <Cta onClick={() => act('Announce the night', announceDeaths)}>
          Break <em>the news</em>
        </Cta>
      </Panel>
    );

  if (win && (day.morning === 'news' || day.execution || !day.vote))
    return (
      <Panel>
        <h2 className="caps dock__line">
          {day.execution?.seat ? <>{seatName(game, day.execution.seat)} was <em>executed</em></> : day.morning === 'news' ? <DeathNews game={game} /> : 'Something has happened'}
        </h2>
        <Whisper idle="Hold to see who has won">{`${win.team === 'good' ? 'Good' : 'Evil'} wins. ${win.reason}`}</Whisper>
        <Cta icon="bell" onClick={() => act('End the game', (g) => endGame(g, win))}>
          End <em>the game</em>
        </Cta>
        {/* No second button for the next night: it would look as if either would do. */}
        <div className="actions">
          <Pill
            onClick={() => {
              setIgnored(win.reason);
              if (day.morning === 'news') act('Open the day', openDay);
            }}
          >
            Play on anyway
          </Pill>
        </div>
      </Panel>
    );

  if (day.morning === 'news')
    return (
      <Panel>
        <h2 className="caps dock__line">
          <DeathNews game={game} />
        </h2>
        <Cta onClick={() => act('Open the day', openDay)}>
          Open <em>the day</em>
        </Cta>
      </Panel>
    );

  if (day.vote) return <VotePanel key={`${day.vote.by}>${day.vote.target}`} game={game} />;

  if (day.execution)
    return (
      <Panel>
        <h2 className="caps dock__line">
          {day.goesOn ? (
            <>
              The game <em>goes on</em>
            </>
          ) : day.execution.seat ? (
            <>
              {seatName(game, day.execution.seat)} was <em>executed</em>
            </>
          ) : (
            <>
              Nobody <em>was executed</em>
            </>
          )}
        </h2>
        {day.goesOn ? (
          <p className="dim">{suspense ? 'The screen asks whether it is over, lets them wait, and then says not yet.' : 'The screen says that nobody has won yet.'}</p>
        ) : day.execution.seat ? (
          <Whisper idle="Hold to see who they were">{executionNote(game)}</Whisper>
        ) : (
          <p className="dim">{executionNote(game)}</p>
        )}
        <Onward game={game} />
      </Panel>
    );

  if (task.kind === 'nominate')
    return (
      <Panel>
        <h2 className="caps dock__line">
          {task.by ? (
            <>
              {seatName(game, task.by)} <em>nominates…</em>
            </>
          ) : (
            <>
              Who is <em>nominating?</em>
            </>
          )}
        </h2>
        <p className="dim">
          {task.by
            ? hasNominated(game, task.by)
              ? 'They have already nominated today. Tap a seat to allow it anyway.'
              : 'Tap the player they nominate.'
            : 'Tap whoever speaks up. Each living player may nominate once a day.'}
        </p>
        <div className="actions">
          <Pill icon="arrow-left" onClick={() => (task.by ? dayTask.set({ kind: 'nominate', by: null }) : idle())}>
            Back
          </Pill>
        </div>
      </Panel>
    );

  if (task.kind === 'shot') return <ShotPanel game={game} task={task} />;
  if (task.kind === 'ending') return <EndingPanel game={game} pick={task.pick} />;

  const block = onTheBlock(game);
  const more = votesToBlock(game);
  const quietSoFar = day.nominations.length === 0;
  return (
    <Panel>
      <header className="dock__head">
        <MuteDay>
          <span className="micro">
            Day {game.cycle} <span className="dim">· {alivePlayers(game).length} alive</span>
          </span>
        </MuteDay>
        <Timer />
      </header>
      <h2 className="caps dock__line">
        {quietSoFar ? (
          <>
            Let them <em>talk first</em>
          </>
        ) : block.seat ? (
          <>
            {seatName(game, block.seat)} <em>is about to die</em>
          </>
        ) : block.tied ? (
          <>
            A tie. <em>Nobody dies</em>
          </>
        ) : (
          <>
            Nobody is <em>about to die</em>
          </>
        )}
      </h2>
      <p className="dim">
        {quietSoFar
          ? 'They may walk around and whisper. When it is time, call them back and ask who wants to nominate.'
          : `${
              block.seat
                ? `${count(block.votes)}. A tie saves them. With ${more}, somebody else dies instead.`
                : block.tied
                  ? `${count(block.votes)} each. It takes ${more} to change that.`
                  : `Not enough so far. It takes ${count(more)}.`
            } Ask for more nominations, or end the day.`}
      </p>
      <Cta icon="point" onClick={() => dayTask.set({ kind: 'nominate', by: null })}>
        New <em>nomination</em>
      </Cta>
      <div className="actions">
        <Pill icon="moon" onClick={() => dayTask.set({ kind: 'ending', pick: block.seat })}>
          End the day
        </Pill>
        <Pill icon="spent" onClick={() => dayTask.set({ kind: 'shot', by: null, target: null })}>
          Slayer’s shot
        </Pill>
      </div>
      {day.nominations.length > 0 && (
        <ul className="ledger nominations">
          {day.nominations.map((n) => (
            <li key={n.id}>
              <span>
                {n.by ? seatName(game, n.by) : 'Someone'} <Icon name="arrow" /> {seatName(game, n.target)}
              </span>
              <span>{n.outcome === 'virgin' ? 'stopped' : `${n.votes.length} / ${n.needed}`}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Silence for the discussion, within reach while it goes on. The day's number gives way to it, because the table shows that too. */
function MuteDay({ children }: { children: React.ReactNode }) {
  const practicing = usePracticing();
  const linked = linkStore.use((l) => l.status === 'linked') && !practicing;
  const { muteDay, music } = useSettings((s) => s.controls);
  if (!linked || music.day === null) return children;
  return (
    <Pill
      icon={muteDay ? 'mute' : 'volume'}
      active={muteDay}
      label={muteDay ? 'The music is muted during the day. Turn it on again' : 'Mute the music during the day'}
      onClick={() => setControls({ muteDay: !muteDay })}
    >
      {muteDay ? 'Muted' : 'Mute'}
    </Pill>
  );
}

const Panel = ({ children }: { children: React.ReactNode }) => <div className="dock__panel">{children}</div>;

const count = (votes: number): string => (votes === 1 ? '1 vote' : `${votes} votes`);

const list = (game: Game, ids: string[]) => ids.map((id) => seatName(game, id)).join(', ');

const DeathNews = ({ game }: { game: Game }) =>
  game.night.deaths.length === 0 ? (
    <>
      Nobody <em>died in the night</em>
    </>
  ) : (
    <>
      {list(game, game.night.deaths)} <em>died in the night</em>
    </>
  );

/** The way from the day into the night. With a public screen it goes past the question whether that was the end. */
function Onward({ game }: { game: Game }) {
  const practicing = usePracticing();
  const hasScreen = linkStore.use((l) => l.status === 'linked' || l.status === 'retrying') && !practicing;
  if (!hasScreen || game.day.goesOn) return <NightButton game={game} wait={game.day.goesOn ? 1200 : 0} />;
  return (
    <Cta icon="screen" onClick={() => act('The game goes on', (g) => void (g.day.goesOn = true))}>
      The game <em>goes on</em>
    </Cta>
  );
}

/** `wait` keeps a double tap on the button before it from starting the night at once. */
function NightButton({ game, wait = 0 }: { game: Game; wait?: number }) {
  const ready = useReady(wait);
  return (
    <Cta
      icon="moon"
      disabled={!ready}
      onClick={() => {
        idle();
        act('Begin the night', (g) => startNight(g, enabledRoles(), secureRng));
      }}
    >
      Begin <em>night {game.cycle + 1}</em>
    </Cta>
  );
}

// Voting ----------------------------------------------------------------------------------------

function VotePanel({ game }: { game: Game }) {
  const vote = game.day.vote!;
  const target = vote.target!;
  const by = vote.by ? seatName(game, vote.by) : 'Someone';
  const stepMs = useSettings((s) => s.controls.stepMs);
  const verdict = nominationVerdict(game, vote.by, target);
  const here = vote.order[vote.cursor];
  // As the town knows it. Nobody is dead before it has been announced.
  const dead = (id: string) => seatById(game, id)?.shownDead ?? false;
  const last = vote.order.length - 1;

  // The hand moves by itself, one player at a time, and waits on the last one before counting.
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (vote.stage !== 'sweep' || !vote.running) return;
    timer.current = setTimeout(
      () =>
        act(null, (g) => {
          const v = g.day.vote;
          if (!v || !v.running) return;
          if (v.cursor >= v.order.length - 1) {
            v.stage = 'tally';
            v.running = false;
          } else v.cursor += 1;
        }),
      vote.cursor < 0 ? 700 : stepMs,
    );
    return () => clearTimeout(timer.current);
  }, [vote.stage, vote.running, vote.cursor, stepMs]);

  // Every nomination asks for the same check, whether or not a rule applies. Otherwise the extra step would point at a Virgin.
  // And until it has been read, there is nothing to press: the count uses up a Virgin's ability.
  const [checked, setChecked] = useState(false);

  const cancel = () => act('Cancel nomination', (g) => void (g.day.vote = null));
  const needed = votesToBlock(game);

  if (vote.stage === 'ready' || vote.stage === 'who')
    return (
      <Panel>
        <h2 className="caps dock__line">
          {by} <em>nominates</em> {seatName(game, target)}
        </h2>
        {(vote.by && hasNominated(game, vote.by)) || wasNominated(game, target) ? (
          <p className="dim">{wasNominated(game, target) ? `${seatName(game, target)} was already nominated today.` : `${by} already nominated today.`}</p>
        ) : null}
        <Whisper idle="Hold to check for special rules" onRead={() => setChecked(true)}>
          {verdict.note}
        </Whisper>
        <p className="dim" role="status">
          {checked ? 'The big button does what the box says.' : 'Let both of them speak. Then hold the box, every time, so that nobody can tell when there is a rule.'}
        </p>
        {/* The same button for every nomination. It does whatever the box says. */}
        <Cta icon="hand" disabled={!checked} onClick={() => act('Go on', (g) => goOn(g, byHand()))}>
          Go <em>on</em>
        </Cta>
        <div className="actions">
          <Pill disabled={!checked} onClick={() => act('Start the count', (g) => startCount(g, byHand()))}>
            Count anyway
          </Pill>
          <Pill icon="close" onClick={cancel}>
            Withdraw
          </Pill>
        </div>
      </Panel>
    );

  const tally = vote.votes.length;
  const butler = butlerNote(game, vote.votes);
  const { votes: best } = onTheBlock(game);
  const verdictSoFar = tally >= needed ? 'enough' : tally > 0 && tally === best && tally >= votesNeeded(game) ? 'tie' : 'short';
  const doubts = <Whisper idle="Hold to check for votes that do not count">{butler ?? 'Every vote counts.'}</Whisper>;
  const record = (
    <Cta icon="check" onClick={() => act('Record the vote', (g) => void closeVote(g))}>
      Record <em>the vote</em>
    </Cta>
  );
  if (vote.stage === 'sweep' && vote.byHand) {
    const spent = vote.votes.filter(dead).map((id) => seatName(game, id));
    return (
      <Panel>
        <div className="line">
          <h2 className="caps dock__line">
            Count <em>the hands</em>
          </h2>
          <IconButton icon="close" caption="Discard" label="Discard this nomination" onClick={cancel} />
        </div>
        <p>
          Point at everyone in turn, {seatName(game, vote.order[0])} first and {seatName(game, vote.order[last])} last. Tap the seats of those who vote.
        </p>
        {/* One line whatever happens. If the panel grew, the seats would move away from the finger. */}
        <p className="micro dim count-line" role="status">
          {verdictSoFar === 'enough' ? 'Enough votes' : verdictSoFar === 'tie' ? 'A tie so far' : `${count(needed)} needed`}
          {spent.length > 0 && ` · Last vote of ${spent.join(', ')}`}
        </p>
        {doubts}
        {record}
        <Pace value={0} />
      </Panel>
    );
  }

  if (vote.stage === 'sweep')
    return (
      <Panel>
        <header className="dock__head">
          <span className="micro">
            {seatName(game, target)} <span className="dim">· {vote.votes.length} of {needed} votes</span>
          </span>
          <span className="micro dim">
            {Math.max(0, vote.cursor + 1)} / {last + 1}
          </span>
        </header>
        <button
          type="button"
          className="vote-button"
          aria-pressed={here !== undefined && vote.votes.includes(here)}
          disabled={here === undefined}
          onClick={() => here && act(null, (g) => toggleVote(g, here))}
        >
          <Icon name="hand" line={3.4} />
          <span className="display">{here ? seatName(game, here) : 'Ready'}</span>
          <span className="micro">
            {!here
              ? `Starting after ${seatName(game, target)}`
              : vote.votes.includes(here)
                ? dead(here)
                  ? 'Votes. That was their last one'
                  : 'Votes'
                : dead(here)
                  ? 'Dead, with one last vote. Tap if their hand is up'
                  : 'Tap if their hand is up'}
          </span>
        </button>
        <Pace value={stepMs} />
        <div className="dock__foot">
          <IconButton icon="arrow-left" caption="Back" label="Back one player" disabled={vote.cursor <= 0} onClick={() => act(null, (g) => void (g.day.vote!.cursor -= 1))} />
          <Cta quiet icon={vote.running ? 'pause' : 'play'} onClick={() => act(null, (g) => void (g.day.vote!.running = !vote.running))}>
            {vote.running ? 'Pause' : 'Carry on'}
          </Cta>
          <IconButton
            icon="arrow"
            caption="Next"
            label="Next player"
            onClick={() =>
              act(null, (g) => {
                const v = g.day.vote!;
                if (v.cursor >= v.order.length - 1) Object.assign(v, { stage: 'tally', running: false });
                else v.cursor += 1;
              })
            }
          />
        </div>
      </Panel>
    );

  return (
    <Panel>
      <h2 className="caps dock__line">
        {seatName(game, target)}: <em>{count(tally)}</em>
      </h2>
      <p className="dim">
        {verdictSoFar === 'enough' ? 'Enough. They are about to die.' : verdictSoFar === 'tie' ? 'A tie. Nobody is about to die.' : `Not enough. ${needed} needed.`} Tap seats to correct the count.
      </p>
      {doubts}
      {record}
      <div className="actions">
        <Pill icon="turn" onClick={() => act('Count again', (g) => void Object.assign(g.day.vote!, { stage: 'sweep', cursor: -1, running: true, votes: [] }))}>
          Count again
        </Pill>
        <Pill icon="close" onClick={cancel}>
          Discard
        </Pill>
      </div>
    </Panel>
  );
}

const byHand = (): boolean => settingsStore.get().count === 'hand';

/** Off, the storyteller points. Otherwise a hand goes round by itself, and this is how fast. Remembered for the next vote. */
function Pace({ value }: { value: number }) {
  return (
    <div className="setting">
      <span className="micro dim">Moving hand</span>
      <Segments
        label="Moving hand"
        value={value}
        options={[
          { value: 0, label: 'Off' },
          { value: 2500, label: 'Slow' },
          { value: 1500, label: 'Steady' },
          { value: 900, label: 'Quick' },
        ]}
        onChange={(pace) => {
          setSettings({ count: pace === 0 ? 'hand' : 'clock' });
          if (pace > 0) setControls({ stepMs: pace });
          act(null, (g) => countBy(g, pace === 0));
        }}
      />
    </div>
  );
}

// Slayer ----------------------------------------------------------------------------------------

/** Anyone may claim the shot, so the screen looks the same whoever takes it. */
function ShotPanel({ game, task }: { game: Game; task: Extract<DayTask, { kind: 'shot' }> }) {
  const { by, target } = task;
  const resolve = (dies: boolean) => {
    if (by && target) act('Slayer’s shot', (g) => resolveShot(g, by, target, dies));
    idle();
  };
  return (
    <Panel>
      <h2 className="caps dock__line">
        {!by ? (
          <>
            Who <em>takes the shot?</em>
          </>
        ) : !target ? (
          <>
            {seatName(game, by)} <em>shoots…</em>
          </>
        ) : (
          <>
            {seatName(game, by)} <em>shoots</em> {seatName(game, target)}
          </>
        )}
      </h2>
      {by && target ? (
        <>
          <Whisper idle="Hold to see what happens">{slayerShot(game, by, target).note}</Whisper>
          <div className="pair">
            <Cta quiet icon="blade" onClick={() => resolve(true)}>
              They die
            </Cta>
            <Cta quiet icon="close" onClick={() => resolve(false)}>
              Nothing
            </Cta>
          </div>
        </>
      ) : (
        <p className="dim">{by ? 'Tap the player they shoot at.' : 'Tap whoever says they are the Slayer. Anybody may claim it, so it looks the same for everyone.'}</p>
      )}
      <div className="actions">
        <Pill icon="arrow-left" onClick={() => (target ? dayTask.set({ kind: 'shot', by, target: null }) : by ? dayTask.set({ kind: 'shot', by: null, target: null }) : idle())}>
          Back
        </Pill>
      </div>
    </Panel>
  );
}

function EndingPanel({ game, pick }: { game: Game; pick: string | null }) {
  const seat = seatById(game, pick);
  return (
    <Panel>
      <h2 className="caps dock__line">
        {seat ? (
          <>
            {seatName(game, seat.id)} <em>is executed</em>
          </>
        ) : (
          <>
            Nobody <em>is executed</em>
          </>
        )}
      </h2>
      <p className="dim">{seat ? 'Tap another seat to change this, or the same seat for nobody.' : 'Tap a seat to execute someone after all.'}</p>
      <Cta
        icon={seat ? 'blade' : 'moon'}
        onClick={() => {
          act('End the day', (g) => closeDay(g, pick));
          idle();
        }}
      >
        {seat ? (
          <>
            Execute <em>{seatName(game, seat.id)}</em>
          </>
        ) : (
          <>
            Close <em>the day</em>
          </>
        )}
      </Cta>
      <div className="actions">
        <Pill icon="arrow-left" onClick={idle}>
          Back
        </Pill>
      </div>
    </Panel>
  );
}

// Timer -----------------------------------------------------------------------------------------

/** Discussion clock, mirrored on the public screen. */
export function Timer() {
  const timer = useSettings((s) => s.controls.timer);
  const running = timer?.endsAt != null;
  const now = useNow(running);
  if (!timer)
    return (
      <span className="timer">
        <span className="micro dim">Timer</span>
        {[1, 3, 5].map((minutes) => (
          <button key={minutes} type="button" className="micro" onClick={() => setControls({ timer: { endsAt: Date.now() + minutes * 60000, left: 0 } })} aria-label={`Start a ${minutes} minute timer`}>
            {minutes} min
          </button>
        ))}
      </span>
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

