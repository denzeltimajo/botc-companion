import { useEffect, useRef, useState } from 'react';
import { act, createStore, enabledRoles, setControls, setSettings, settingsStore, useGame, usePracticing, useSettings } from '../../app/store';
import { useReady } from '../../app/hooks';
import {
  MERCY,
  answerQuestion,
  butlerNote,
  butlerRule,
  checkWin,
  closeVote,
  countBy,
  countHand,
  curse,
  curseNote,
  executionNote,
  fateOf,
  goOn,
  gossipNote,
  hasNominated,
  hearGossip,
  lastWords,
  nominationVerdict,
  onTheBlock,
  questionNote,
  resolveShot,
  setNominee,
  slayerShot,
  startCount,
  storytellerDied,
  stumble,
  stumbleNote,
  tallyOf,
  tellSavant,
  toggleExtra,
  toggleVote,
  visitNote,
  votesNeeded,
  votesToBlock,
  wasNominated,
  type Reply,
} from '../../game/day';
import { announceDeaths, closeDay, endGame, openDay, startNight } from '../../game/game';
import { secureRng } from '../../game/random';
import { taleFor, talesFor, type Tale } from '../../game/savant';
import { alivePlayers, players, seatById, seatName } from '../../game/seating';
import type { CountWay, Game, RoleId } from '../../game/types';
import { Cta, IconButton, Pill, Segments, Whisper } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { Timer } from './Timer';
import { Headline, MuteDay } from './MuteDay';
import { linkStore } from './session';

/** What the storyteller is in the middle of doing by day. */
export type DayTask =
  | { kind: 'idle' }
  | { kind: 'nominate'; by: string | null }
  /** Somebody says that they are the Slayer, the Moonchild or the Klutz, and chooses somebody. */
  | { kind: 'shot' | 'curse' | 'stumble'; by: string | null; target: string | null }
  /** Somebody says that they are the Gossip, the Artist or the Savant, and wants to talk. */
  | { kind: 'gossip' | 'question' | 'visit'; by: string | null }
  | { kind: 'ending'; pick: string | null };

export const dayTask = createStore<DayTask>({ kind: 'idle' });
const idle = () => dayTask.set({ kind: 'idle' });

/**
 * Whether anybody at this table could have one of these characters, going by what the players can read. It must not depend on
 * who is really in the game, because the buttons it brings are there for everybody to see.
 */
const mayHave = (roles: readonly RoleId[]): boolean => roles.some((id) => enabledRoles().has(id));
/** For executions it is only about what the storyteller has to know, so somebody who really is there counts as well. */
const mercy = (game: Game): boolean => mayHave(MERCY) || players(game).some((s) => s.role !== null && MERCY.includes(s.role));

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
  if (task.kind === 'shot' || task.kind === 'curse' || task.kind === 'stumble') {
    if (!task.by) dayTask.set({ ...task, by: id });
    else dayTask.set({ ...task, target: id });
    return true;
  }
  if (task.kind === 'gossip' || task.kind === 'question' || task.kind === 'visit') {
    dayTask.set({ kind: task.kind, by: id });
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
        <Headline big>Good morning</Headline>
        <p className="dim">Ask everyone to open their eyes.{game.cycle === 1 && ' From now on, characters only show while you hold the eye in the corner.'}</p>
        <Whisper idle="Hold to see who died">
          {[
            storytellerDied(game.cycle, game.night.deaths)
              ? 'No player died, so the town will hear that the storyteller did.'
              : game.night.deaths.length === 0
                ? 'Nobody died in the night.'
                : `Died in the night: ${list(game, game.night.deaths)}.`,
            game.night.revived?.length ? `Alive again: ${list(game, game.night.revived)}.` : null,
            ...game.night.deaths.map((id) => lastWords(game, id)),
          ]
            .filter(Boolean)
            .join(' ')}
        </Whisper>
        <Cta onClick={() => act('Announce the night', announceDeaths)}>
          Break <em>the news</em>
        </Cta>
      </Panel>
    );

  if (win && (day.morning === 'news' || day.execution || !day.vote))
    return (
      <Panel>
        <Headline>
          {day.execution?.seat ? <Executed game={game} /> : day.morning === 'news' ? <DeathNews game={game} /> : 'Something has happened'}
        </Headline>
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
        <Headline>
          <DeathNews game={game} />
        </Headline>
        <Cta onClick={() => act('Open the day', openDay)}>
          Open <em>the day</em>
        </Cta>
      </Panel>
    );

  if (day.vote) return <VotePanel key={`${day.vote.by}>${day.vote.target}`} game={game} />;
  // Whoever was just executed may turn out to be the Moonchild or the Klutz.
  if (task.kind === 'curse') return <CursePanel game={game} task={task} />;
  if (task.kind === 'stumble') return <StumblePanel game={game} task={task} />;

  if (day.execution)
    return (
      <Panel>
        <Headline>
          {day.goesOn ? (
            <>
              The game <em>goes on</em>
            </>
          ) : day.execution.seat ? (
            <Executed game={game} />
          ) : (
            <>
              Nobody <em>was executed</em>
            </>
          )}
        </Headline>
        {day.goesOn ? (
          <p className="dim">{suspense ? 'The screen asks whether it is over, lets them wait, and then says not yet.' : 'The screen says that nobody has won yet.'}</p>
        ) : day.execution.seat ? (
          <Whisper idle={`Hold to see who they ${day.execution.survived ? 'are' : 'were'}`}>{executionNote(game)}</Whisper>
        ) : (
          <p className="dim">{executionNote(game)}</p>
        )}
        <Onward game={game} />
        {!day.goesOn && mayHave(['moonchild', 'klutz']) && (
          <div className="actions">
            <LastWordsPills />
          </div>
        )}
      </Panel>
    );

  if (task.kind === 'nominate')
    return (
      <Panel>
        <Headline>
          {task.by ? (
            <>
              {seatName(game, task.by)} <em>nominates…</em>
            </>
          ) : (
            <>
              Who is <em>nominating?</em>
            </>
          )}
        </Headline>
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
  if (task.kind === 'gossip') return <GossipPanel game={game} by={task.by} />;
  if (task.kind === 'question') return <QuestionPanel game={game} by={task.by} />;
  if (task.kind === 'visit') return <VisitPanel key={task.by} game={game} by={task.by} />;
  if (task.kind === 'ending') return <EndingPanel game={game} pick={task.pick} />;

  const block = onTheBlock(game);
  const more = votesToBlock(game);
  const quietSoFar = day.nominations.length === 0;
  return (
    <Panel>
      <header className="dock__head dock__head--day">
        <span className="micro">
          Day {game.cycle} <span className="dim">· {alivePlayers(game).length} alive</span>
        </span>
        <Timer theme="day" />
      </header>
      <Headline>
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
      </Headline>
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
        {mayHave(['slayer']) && (
          <Pill icon="spent" onClick={() => dayTask.set({ kind: 'shot', by: null, target: null })}>
            Slayer’s shot
          </Pill>
        )}
        {mayHave(['gossip']) && (
          <Pill icon="speech" onClick={() => dayTask.set({ kind: 'gossip', by: null })}>
            Gossip
          </Pill>
        )}
        {mayHave(['artist']) && (
          <Pill icon="help" onClick={() => dayTask.set({ kind: 'question', by: null })}>
            Artist
          </Pill>
        )}
        {mayHave(['savant']) && (
          <Pill icon="bulb" onClick={() => dayTask.set({ kind: 'visit', by: null })}>
            Savant
          </Pill>
        )}
        <LastWordsPills />
      </div>
      {day.nominations.length > 0 && (
        <ul className="ledger nominations">
          {day.nominations.map((n) => (
            <li key={n.id}>
              <span>
                {n.by ? seatName(game, n.by) : 'Someone'} <Icon name="arrow" /> {seatName(game, n.target)}
              </span>
              <span>{n.outcome === 'virgin' ? 'stopped' : `${tallyOf(n)} / ${n.needed}`}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const Panel = ({ children }: { children: React.ReactNode }) => <div className="dock__panel">{children}</div>;

const count = (votes: number): string => (votes === 1 ? '1 vote' : `${votes} votes`);

const list = (game: Game, ids: string[]) => ids.map((id) => seatName(game, id)).join(', ');

const DeathNews = ({ game }: { game: Game }) => {
  const { deaths, revived = [] } = game.night;
  const story = storytellerDied(game.cycle, deaths);
  return (
    <>
      {story ? 'The storyteller' : deaths.length === 0 ? 'Nobody' : list(game, deaths)} <em>died in the night</em>
      {story && (
        <>
          . Find the Demon <em>who killed them</em>
        </>
      )}
      {revived.length > 0 && (
        <>
          , and {list(game, revived)} <em>{revived.length === 1 ? 'is' : 'are'} alive again</em>
        </>
      )}
    </>
  );
};

/** As the town hears it. Why somebody survived is nobody's business. */
const Executed = ({ game }: { game: Game }) => (
  <>
    {seatName(game, game.day.execution!.seat)} was <em>executed</em>
    {game.day.execution!.survived && (
      <>
        , but <em>lives</em>
      </>
    )}
  </>
);

/** For those who choose somebody once they have died. */
const LastWordsPills = () => (
  <>
    {mayHave(['moonchild']) && (
      <Pill icon="ghost" onClick={() => dayTask.set({ kind: 'curse', by: null, target: null })}>
        Moonchild
      </Pill>
    )}
    {mayHave(['klutz']) && (
      <Pill icon="dizzy" onClick={() => dayTask.set({ kind: 'stumble', by: null, target: null })}>
        Klutz
      </Pill>
    )}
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
        <Headline>
          {by} <em>nominates</em> {seatName(game, target)}
        </Headline>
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
        <Cta icon="hand" disabled={!checked} onClick={() => act('Go on', (g) => goOn(g, settingsStore.get().countBy))}>
          Go <em>on</em>
        </Cta>
        <div className="actions">
          <Pill disabled={!checked} onClick={() => act('Start the count', (g) => startCount(g, settingsStore.get().countBy))}>
            Count anyway
          </Pill>
          <Pill icon="close" onClick={cancel}>
            Withdraw
          </Pill>
        </div>
      </Panel>
    );

  const tally = tallyOf(vote);
  const extra = vote.extra ?? 0;
  const butler = butlerNote(game, vote.votes, extra);
  const { votes: best } = onTheBlock(game);
  const verdictSoFar = tally >= needed ? 'enough' : tally > 0 && tally === best && tally >= votesNeeded(game) ? 'tie' : 'short';
  // Both are there at every count and name no character. Turning up only when needed, they would tell that there is a Butler.
  const doubts = (
    <div className="doubts">
      <Whisper idle="Hold to check for special votes">{butler ?? 'Nothing to change. Every vote counts.'}</Whisper>
      <button type="button" className="doubts__extra" aria-pressed={extra > 0} aria-label="Count one more vote" onClick={() => act(null, toggleExtra)}>
        <span className="numeral">+1</span>
        <span className="micro">{extra > 0 ? 'Added' : 'Vote'}</span>
      </button>
    </div>
  );
  // Quiet, because by day the black button is the one pressed without looking. This one ends the count, so it must not be hit by habit.
  const record = (
    <Cta quiet className="cta--record" icon="check" onClick={() => act('Record the vote', (g) => void closeVote(g))}>
      Record <em>the vote</em>
    </Cta>
  );
  const [first, end] = [seatName(game, vote.order[0]), seatName(game, vote.order[last])];
  const spent = vote.votes.filter(dead).map((id) => seatName(game, id));
  const discard = <IconButton icon="close" caption="Discard" label="Discard this nomination" onClick={cancel} />;
  // One line whatever happens. If the panel grew, everything on it would move away from the finger.
  const status = (
    <p className="micro dim count-line" role="status">
      {verdictSoFar === 'enough' ? 'Enough votes' : verdictSoFar === 'tie' ? 'A tie so far' : `${count(needed)} needed`}
      {extra > 0 && ` · ${extra} added`}
      {spent.length > 0 && ` · Last vote of ${spent.join(', ')}`}
      {spent.length > tally && '. Count their hands, too'}
    </p>
  );

  if (vote.stage === 'sweep' && vote.hands !== undefined) {
    const add = (step: 1 | -1) => {
      navigator.vibrate?.(step > 0 ? 14 : [14, 70, 14]);
      act(null, (g) => countHand(g, step));
    };
    return (
      <Panel>
        <Headline aside={discard}>
          Count <em>the hands</em>
        </Headline>
        <p>
          {first} first, {end} last.
        </p>
        {status}
        <div className="doubts">
          <Whisper idle="Hold to check for special votes">{butlerRule(game) ?? 'Nobody to look out for. Every hand counts.'}</Whisper>
          <button type="button" className="doubts__extra" aria-label="One hand less" disabled={tally === 0} onClick={() => add(-1)}>
            {/* A dash, because the minus sign of this font is hardly longer than a hyphen. The button has a name of its own. */}
            <span className="numeral">–1</span>
          </button>
        </div>
        {/*
         * Large enough to be hit while looking at the table. It counts when the finger goes down, so a finger that slides or
         * lifts somewhere else makes no difference.
         */}
        <button
          type="button"
          className="counter"
          aria-label="One hand more"
          disabled={tally >= vote.order.length}
          onPointerDown={(e) => e.button === 0 && add(1)}
          // Without a finger or a mouse, so with a keyboard or a screen reader.
          onClick={(e) => e.detail === 0 && add(1)}
        >
          <span className="numeral">+1</span>
          <span className="micro">
            For every raised hand
            {vote.order.some(dead) && <small>If they are dead, tap their name as well</small>}
          </span>
        </button>
        {record}
        <Ways now="hands" />
      </Panel>
    );
  }

  if (vote.stage === 'sweep' && vote.byHand)
    return (
      <Panel>
        <Headline aside={discard}>
          Count <em>the hands</em>
        </Headline>
        <p>
          Point at everyone in turn, {first} first and {end} last. Tap the seats of those who vote.
        </p>
        {status}
        {doubts}
        {record}
        <Ways now="names" />
      </Panel>
    );

  if (vote.stage === 'sweep')
    return (
      <Panel>
        <header className="dock__head">
          <span className="micro">
            {seatName(game, target)} <span className="dim">· {vote.votes.length} of {needed} votes</span>
          </span>
          <span className="headline">
            <span className="micro dim">
              {Math.max(0, vote.cursor + 1)} / {last + 1}
            </span>
            <MuteDay />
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
        <Ways now="clock" />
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
      <Headline>
        {seatName(game, target)}: <em>{count(tally)}</em>
      </Headline>
      <p className="dim">
        {verdictSoFar === 'enough' ? 'Enough. They are about to die.' : verdictSoFar === 'tie' ? 'A tie. Nobody is about to die.' : `Not enough. ${needed} needed.`}
        {extra > 0 && ` ${extra} added.`} Tap seats to correct the count.
      </p>
      {doubts}
      {record}
      <div className="actions">
        <Pill icon="turn" onClick={() => act('Count again', (g) => void Object.assign(g.day.vote!, { stage: 'sweep', cursor: -1, running: true, votes: [], extra: 0 }))}>
          Count again
        </Pill>
        <Pill icon="close" onClick={cancel}>
          Discard
        </Pill>
      </div>
    </Panel>
  );
}

/** The three ways of counting. Whichever was used last is there again for the next vote. */
const Ways = ({ now }: { now: CountWay }) => (
  <div className="setting">
    <span className="micro dim">Count by</span>
    <Segments
      label="How to count"
      value={now}
      options={[
        { value: 'hands', label: '+1', name: 'Raised hands, with a button' },
        { value: 'names', label: 'Names', name: 'Names, by tapping whoever votes' },
        { value: 'clock', label: 'Moving hand', name: 'A hand that goes round by itself' },
      ]}
      onChange={(way) => {
        setSettings({ countBy: way });
        act(null, (g) => countBy(g, way));
      }}
    />
  </div>
);

/** How fast the hand goes round. */
const Pace = ({ value }: { value: number }) => (
  <div className="setting">
    <span className="micro dim">Pace</span>
    <Segments
      label="Pace of the hand"
      value={value}
      options={[
        { value: 2500, label: 'Slow' },
        { value: 1500, label: 'Steady' },
        { value: 900, label: 'Quick' },
      ]}
      onChange={(pace) => setControls({ stepMs: pace })}
    />
  </div>
);

// Slayer ----------------------------------------------------------------------------------------

/** Anyone may claim the shot, so the screen looks the same whoever takes it. */
function ShotPanel({ game, task }: { game: Game; task: Extract<DayTask, { target: string | null }> }) {
  const { by, target } = task;
  const resolve = (dies: boolean) => {
    if (by && target) act('Slayer’s shot', (g) => resolveShot(g, by, target, dies));
    idle();
  };
  return (
    <Panel>
      <Headline>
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
      </Headline>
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

// Things that players say out loud ----------------------------------------------------------------

/** Anybody may say that they are the Gossip, so this looks the same whoever does. */
function GossipPanel({ game, by }: { game: Game; by: string | null }) {
  const [read, setRead] = useState<string | null>(null);
  const hear = (isTrue: boolean) => {
    if (by) act('Note the gossip', (g) => hearGossip(g, by, isTrue));
    idle();
  };
  return (
    <Panel>
      <Headline>
        {by ? (
          <>
            {seatName(game, by)} <em>gossips</em>
          </>
        ) : (
          <>
            Who <em>is gossiping?</em>
          </>
        )}
      </Headline>
      {by ? (
        <>
          <Whisper key={by} idle="Hold to see what it does" onRead={() => setRead(by)}>
            {gossipNote(game, by).note}
          </Whisper>
          <p className="dim">{read === by ? 'Is it true, as things are now? Do not say so out loud.' : 'Listen to what they say. Then hold the box, whoever it is.'}</p>
          <div className="pair">
            <Cta quiet icon="check" disabled={read !== by} onClick={() => hear(true)}>
              True
            </Cta>
            <Cta quiet icon="close" disabled={read !== by} onClick={() => hear(false)}>
              Not true
            </Cta>
          </div>
        </>
      ) : (
        <p className="dim">Tap whoever says they are the Gossip and has something to tell. Anybody may claim it, so it looks the same for everyone.</p>
      )}
      <div className="actions">
        <Pill icon="arrow-left" onClick={() => (by ? dayTask.set({ kind: 'gossip', by: null }) : idle())}>
          Back
        </Pill>
      </div>
    </Panel>
  );
}

/** The same for somebody who has died and says that they are the Moonchild. */
function CursePanel({ game, task }: { game: Game; task: Extract<DayTask, { target: string | null }> }) {
  const { by, target } = task;
  const back = () => (target ? dayTask.set({ ...task, target: null }) : by ? dayTask.set({ ...task, by: null }) : idle());
  return (
    <Panel>
      <Headline>
        {!by ? (
          <>
            Who <em>is the Moonchild?</em>
          </>
        ) : !target ? (
          <>
            {seatName(game, by)} <em>chooses…</em>
          </>
        ) : (
          <>
            {seatName(game, by)} <em>chooses</em> {seatName(game, target)}
          </>
        )}
      </Headline>
      {by && target ? (
        <>
          <Whisper key={target} idle="Hold to see what it does">
            {curseNote(game, by, target).note}
          </Whisper>
          <Cta
            icon="check"
            onClick={() => {
              act('Note the Moonchild’s choice', (g) => curse(g, by, target));
              idle();
            }}
          >
            Note <em>the choice</em>
          </Cta>
        </>
      ) : (
        <p className="dim">{by ? 'Tap the living player they choose.' : 'Tap the dead player who says they are the Moonchild. Anybody may claim it, so it looks the same for everyone.'}</p>
      )}
      <div className="actions">
        <Pill icon="arrow-left" onClick={back}>
          Back
        </Pill>
      </div>
    </Panel>
  );
}

/** Another one who has died and chooses somebody. This time the game itself is at stake. */
function StumblePanel({ game, task }: { game: Game; task: Extract<DayTask, { target: string | null }> }) {
  const { by, target } = task;
  const [read, setRead] = useState<string | null>(null);
  const checked = target !== null && read === target;
  const back = () => (target ? dayTask.set({ ...task, target: null }) : by ? dayTask.set({ ...task, by: null }) : idle());
  const resolve = (loses: boolean) => {
    if (by && target) act('Note the Klutz’s choice', (g) => stumble(g, by, target, loses));
    idle();
  };
  return (
    <Panel>
      <Headline>
        {!by ? (
          <>
            Who <em>is the Klutz?</em>
          </>
        ) : !target ? (
          <>
            {seatName(game, by)} <em>chooses…</em>
          </>
        ) : (
          <>
            {seatName(game, by)} <em>chooses</em> {seatName(game, target)}
          </>
        )}
      </Headline>
      {by && target ? (
        <>
          <Whisper key={target} idle="Hold to see what it does" onRead={() => setRead(target)}>
            {stumbleNote(game, by, target).note}
          </Whisper>
          <p className="dim">{checked ? 'Tap what the box says. If their team loses, the game is over.' : 'Hold the box first, whoever it is.'}</p>
          <div className="pair">
            <Cta quiet icon="skull" disabled={!checked} onClick={() => resolve(true)}>
              They lose
            </Cta>
            <Cta quiet icon="close" disabled={!checked} onClick={() => resolve(false)}>
              Nothing
            </Cta>
          </div>
        </>
      ) : (
        <p className="dim">{by ? 'Tap the living player they choose.' : 'Tap the dead player who says they are the Klutz. Anybody may claim it, so it looks the same for everyone.'}</p>
      )}
      <div className="actions">
        <Pill icon="arrow-left" onClick={back}>
          Back
        </Pill>
      </div>
    </Panel>
  );
}

/** Anybody may take the storyteller aside and say that they are the Artist. What they ask is between the two of them. */
function QuestionPanel({ game, by }: { game: Game; by: string | null }) {
  const [read, setRead] = useState<string | null>(null);
  const checked = by !== null && read === by;
  const reply = (said: Reply) => {
    if (by) act('Note your answer', (g) => answerQuestion(g, by, said));
    idle();
  };
  return (
    <Panel>
      <Headline>
        {by ? (
          <>
            {seatName(game, by)} <em>asks you something</em>
          </>
        ) : (
          <>
            Who <em>is the Artist?</em>
          </>
        )}
      </Headline>
      {by ? (
        <>
          <Whisper key={by} idle="Hold to see how to answer" onRead={() => setRead(by)}>
            {questionNote(game, by).note}
          </Whisper>
          <p className="dim">{checked ? 'Answer them quietly. Then tap what you have said.' : 'Listen to the question. Then hold the box before you answer, whoever it is.'}</p>
          <div className="pair">
            <Cta quiet icon="check" disabled={!checked} onClick={() => reply('yes')}>
              Yes
            </Cta>
            <Cta quiet icon="close" disabled={!checked} onClick={() => reply('no')}>
              No
            </Cta>
          </div>
        </>
      ) : (
        <p className="dim">Tap whoever has taken you aside and says they are the Artist. Anybody may claim it, so it looks the same for everyone.</p>
      )}
      <div className="actions">
        <Pill icon="arrow-left" onClick={() => (by ? dayTask.set({ kind: 'question', by: null }) : idle())}>
          Back
        </Pill>
        {by && (
          <Pill icon="help" disabled={!checked} onClick={() => reply('unknown')}>
            I do not know
          </Pill>
        )}
      </div>
    </Panel>
  );
}

/** And for somebody who says that they are the Savant. They hear two things, which the app suggests to the storyteller. */
function VisitPanel({ game, by }: { game: Game; by: string | null }) {
  const [read, setRead] = useState(false);
  // For everybody, so that there is nothing to see or wait for, whoever it is.
  const [tales, setTales] = useState<[Tale, Tale] | null>(() => {
    const seat = by ? seatById(game, by) : undefined;
    return seat ? talesFor(game, seat, visitNote(game, seat.id).works, enabledRoles(), secureRng) : null;
  });
  const { note, counts } = by ? visitNote(game, by) : { note: '', counts: false };
  const change = (at: 0 | 1) => {
    const seat = by ? seatById(game, by) : undefined;
    if (!seat || !tales) return;
    const other = taleFor(game, seat, tales[at].right, enabledRoles(), secureRng, [tales[0].about, tales[1].about]);
    setTales(at === 0 ? [other, tales[1]] : [tales[0], other]);
  };
  const done = (said: readonly Tale[]) => {
    if (by) act('Note the visit', (g) => tellSavant(g, by, said));
    idle();
  };
  return (
    <Panel>
      <Headline>
        {by ? (
          <>
            {seatName(game, by)} <em>comes to you</em>
          </>
        ) : (
          <>
            Who <em>is the Savant?</em>
          </>
        )}
      </Headline>
      {by && tales ? (
        <>
          <Whisper idle="Hold to see what to tell them" onRead={() => setRead(true)}>
            {note}
            {counts &&
              tales.map(({ text, right, about }) => (
                <span key={about} className="tale">
                  <b>{text}</b> {right ? 'True' : 'False'}
                </span>
              ))}
          </Whisper>
          <p className="dim">{read ? 'Talk to them quietly. You can hold the box again at any time.' : 'Take them aside. Then hold the box before you say anything, whoever it is.'}</p>
          <Cta icon="check" disabled={!read} onClick={() => done(tales)}>
            Done <em>talking</em>
          </Cta>
        </>
      ) : (
        <p className="dim">Tap whoever has come to you and says they are the Savant. Anybody may claim it, so it looks the same for everyone.</p>
      )}
      <div className="actions">
        <Pill icon="arrow-left" onClick={() => (by ? dayTask.set({ kind: 'visit', by: null }) : idle())}>
          Back
        </Pill>
        {by && (
          <>
            <Pill icon="dice" onClick={() => change(0)}>
              Change first
            </Pill>
            <Pill icon="dice" onClick={() => change(1)}>
              Change second
            </Pill>
            <Pill icon="speech" disabled={!read} onClick={() => done([])}>
              My own words
            </Pill>
          </>
        )}
      </div>
    </Panel>
  );
}

// The end of the day ------------------------------------------------------------------------------

function EndingPanel({ game, pick }: { game: Game; pick: string | null }) {
  const seat = seatById(game, pick);
  // Some characters survive an execution. As long as there may be one, every execution asks for the same check.
  const checks = seat !== undefined && mercy(game);
  const [read, setRead] = useState<string | null>(null);
  const checked = !checks || read === pick;
  const close = (lives?: boolean) => {
    act('End the day', (g) => closeDay(g, pick, lives));
    idle();
  };
  return (
    <Panel>
      <Headline>
        {seat ? (
          <>
            {seatName(game, seat.id)} <em>is executed</em>
          </>
        ) : (
          <>
            Nobody <em>is executed</em>
          </>
        )}
      </Headline>
      <p className="dim">{seat ? 'Tap another seat to change this, or the same seat for nobody.' : 'Tap a seat to execute someone after all.'}</p>
      {checks && (
        <>
          <Whisper key={seat.id} idle="Hold to see what happens" onRead={() => setRead(seat.id)}>
            {fateOf(game, seat.id).note}
          </Whisper>
          <p className="dim" role="status">
            {checked ? 'The big button does what the box says.' : 'Hold the box before every execution, so that nobody can tell when there is something in it.'}
          </p>
        </>
      )}
      <Cta icon={seat ? 'blade' : 'moon'} disabled={!checked} onClick={() => close()}>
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
        {checks && (
          <>
            <Pill disabled={!checked} onClick={() => close(false)}>
              They die
            </Pill>
            <Pill disabled={!checked} onClick={() => close(true)}>
              They live
            </Pill>
          </>
        )}
      </div>
    </Panel>
  );
}
