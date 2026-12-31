import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { counted, type PublicSeat, type PublicState } from '../../game/publicState';
import { storytellerDied } from '../../game/day';
import { screenFraction } from '../../game/ring';
import { Icon, type IconName } from '../../ui/Icon';
import { GrimoireSpot, PlayerCard, fitName, fitWhole, linesUnder, type CardSeat } from '../../ui/PlayerCard';
import { QrCode } from '../../ui/QrCode';
import { SeatRing, roomFor } from '../../ui/SeatRing';
import { Lava } from '../../ui/Lava';
import { Cut, Marquee } from '../../ui/Type';
import { formatTime } from '../../game/time';
import { LessonShow } from '../lesson/LessonShow';
import { Glide, RollCall } from './RollCall';

const nameOf = (state: PublicState, id: string | null): string => {
  const index = state.seats.findIndex((s) => s.id === id);
  return index < 0 ? 'Someone' : state.seats[index]!.name.trim() || `Seat ${index + 1}`;
};

/** Large words, or a code to scan, that may reach into every corner. As opposed to names around a table, which can give way one by one. */
export const isWords = ({ scene, card }: PublicState): boolean =>
  scene === 'card' ? card !== null && !['seats', 'choose', 'grimoire'].includes(card.kind) : ['message', 'guide', 'wake', 'question', 'ongoing'].includes(scene);

/** Names around a table, with the running text below them. */
export const hasStrip = ({ scene }: PublicState): boolean => !['blank', 'message', 'guide', 'lesson', 'card', 'wake', 'question', 'ongoing'].includes(scene);

const place = (state: PublicState) => (i: number, n: number) => screenFraction(i, n, state.screenAt, state.flip);

export function Scene({ state }: { state: PublicState }) {
  switch (state.scene) {
    case 'blank':
      return null;
    case 'message':
      return (
        <div className="scene scene--words" key="message">
          <Lava className="scene__lava" />
          <p className="display">{state.message || 'Back soon'}</p>
        </div>
      );
    case 'guide':
      return (
        <div className="scene scene--guide" key="guide">
          <div>
            <p className="display">
              Who could <br />
              be here?
            </p>
            <p className="caps">
              Scan for <em>every character</em>
              {state.tips && (
                <>
                  {' '}
                  and <em>how to play them</em>
                </>
              )}
            </p>
          </div>
          <QrCode value={state.guide} label="QR code for the character guide" />
        </div>
      );
    case 'lesson':
      return state.lesson && <LessonShow lesson={state.lesson} players={state.seats.filter((seat) => !seat.empty).length} />;
    case 'card':
      return <NightCard state={state} />;
    case 'wake':
      return (
        <div className="scene scene--wake" key="wake">
          <Lava className="scene__lava" />
          <p className="display">
            {/* On the big screen a hairline or a sliced letter looks like a fault, so the cut runs unseen between the words. */}
            <Cut text="Wake up" cuts={[{ at: 68, lean: -1.6, slip: -0.06, line: false }]} />
          </p>
          <p className="caps">
            Day {state.cycle} <em>begins</em>
          </p>
        </div>
      );
    case 'question':
      return (
        <div className="scene scene--question" key="question">
          <Lava className="scene__lava" />
          <p className="display">Is it over?</p>
        </div>
      );
    case 'ongoing':
      return (
        <div className="scene scene--ongoing" key="ongoing">
          <Lava className="scene__lava" />
          {state.suspense ? (
            <>
              <p className="display">Not yet</p>
              <p className="caps">
                The game <em>goes on</em>
              </p>
            </>
          ) : (
            <>
              <p className="display scene__plain">
                The game <br />
                goes on
              </p>
              <p className="caps">
                Nobody has won <em>yet</em>
              </p>
            </>
          )}
        </div>
      );
    default:
      return <Town state={state} />;
  }
}

/** Dark throughout. Reached and left without any flash, because everyone else has their eyes closed. */
function NightCard({ state }: { state: PublicState }) {
  if (!state.card) return null;
  const secrets = new Map(state.grimoire?.map((s) => [s.id, s]));
  const seats: CardSeat[] = state.seats.map((s) => ({
    id: s.id,
    name: s.name,
    empty: s.empty,
    dead: s.dead,
    role: secrets.get(s.id)?.role ?? null,
    believes: secrets.get(s.id)?.believes ?? null,
    tokens: secrets.get(s.id)?.tokens ?? [],
    turned: secrets.get(s.id)?.turned,
  }));
  // A new card fades in. A seat being marked on the same card does not.
  const same = JSON.stringify(state.card, (field, value: unknown) => (field === 'picked' ? undefined : value));
  return (
    <div className="scene__card" key={same}>
      <PlayerCard card={state.card} seats={seats} place={place(state)} large />
    </div>
  );
}

function Town({ state }: { state: PublicState }) {
  const { scene, vote } = state;
  const reveal = new Map(state.reveal?.map((s) => [s.id, s]));
  const shown: CardSeat[] = state.seats.map((seat) => ({ ...seat, role: reveal.get(seat.id)?.role, believes: reveal.get(seat.id)?.believes, turned: reveal.get(seat.id)?.turned }));
  const voted = new Set(vote?.votes);
  const ready = new Set(state.join?.ready);
  const sweeping = vote?.stage === 'sweep' && vote.cursor >= 0;
  // Somebody who has just been executed looks like everybody else who is dead.
  const fell = (id: string) => scene === 'execution' && state.executionDied && state.news.includes(id);

  return (
    <div className="town" key="town">
      <div className="town__ring">
        <SeatRing
          seats={state.seats}
          place={place(state)}
          max={reveal.size > 0 ? 170 : 230}
          share={reveal.size > 0 ? 0.18 : scene === 'join' ? 0.185 : 0.235}
          min={40}
          gap={8}
          {...(reveal.size > 0 ? {} : { aspect: (w: number, h: number) => (w > h * 1.2 ? 1.36 : 0.96) })}
          squareness={2.7}
          clearCentre={scene === 'lobby' || scene === 'join' || scene === 'over' ? 'measured' : true}
          {...(reveal.size > 0 ? { labels: roomFor(19, Math.max(...shown.map(linesUnder))) } : {})}
          {...(scene === 'join' ? {} : { ray: (seat: PublicSeat) => (seat.empty ? null : scene === 'vote' && voted.has(seat.id) ? 'lit' : '') })}
          hand={sweeping ? (vote.order[vote.cursor] ?? null) : null}
          handMs={Math.min(500, (vote?.stepMs ?? 1500) * 0.45)}
          render={(seat, i) => {
            // A gap is only room between two people.
            if (seat.empty) return null;
            if (reveal.has(seat.id)) return <GrimoireSpot colored seat={shown[i]!} name={nameOf(state, seat.id)} />;
            return (
              <TownToken
                seat={seat}
                name={nameOf(state, seat.id)}
                voted={scene === 'vote' && voted.has(seat.id)}
                ready={ready.has(seat.id)}
                called={scene === 'join' && !ready.has(seat.id) ? place(state)(i, state.seats.length) : null}
                current={sweeping && vote.order[vote.cursor] === seat.id}
                target={(scene === 'vote' && vote?.target === seat.id) || (state.news.includes(seat.id) && !fell(seat.id))}
                doomed={(scene === 'day' || scene === 'vote') && state.block.seat === seat.id}
              />
            );
          }}
        >
          <Centre state={state} />
        </SeatRing>
      </div>
      {(scene === 'day' || scene === 'vote') && <Legend seats={state.seats} doomed={state.block.seat} />}
      <Marquee items={ticker(state)} />
    </div>
  );
}

/** Explains only the markers that are on screen right now. */
function Legend({ seats, doomed }: { seats: PublicSeat[]; doomed: string | null }) {
  const entries: Array<[boolean, IconName, string, boolean]> = [
    [doomed !== null, 'skull', 'About to die', false],
    [seats.some((s) => s.dead && s.ghostVote), 'hand', 'Dead, one vote left', false],
    [seats.some((s) => s.dead && !s.ghostVote), 'hand', 'Dead, vote used', true],
    [seats.some((s) => s.nominated), 'point', 'Has nominated today', false],
    [seats.some((s) => s.accused && s.id !== doomed), 'blade', 'Was nominated today', false],
  ];
  return (
    <ul className="legend micro">
      {entries
        .filter(([used]) => used)
        .map(([, icon, text, spent]) => (
          <li key={text}>
            <span data-spent={spent ? '' : undefined}>
              <Icon name={icon} />
            </span>
            {text}
          </li>
        ))}
    </ul>
  );
}

interface TownTokenProps {
  seat: PublicSeat;
  name: string;
  voted: boolean;
  ready: boolean;
  /** Still has to scan the code for their own character. How far around the table they sit, because they are asked in turn. */
  called: number | null;
  current: boolean;
  target: boolean;
  /** Enough votes, and nobody has more. */
  doomed: boolean;
}

function TownToken({ seat, name, voted, ready, called, current, target, doomed }: TownTokenProps) {
  const flag = (on: boolean) => (on ? '' : undefined);
  // Voters turn black. Whoever is black already needs another sign, and they often vote, to save themselves.
  const raised = voted && doomed;
  return (
    <span
      className="spot spot--town"
      data-dead={flag(seat.dead)}
      data-voted={flag(voted)}
      data-ready={flag(ready)}
      data-called={flag(called !== null)}
      data-current={flag(current)}
      data-target={flag(target)}
      data-doomed={flag(doomed)}
      style={called === null ? undefined : ({ '--at': called } as CSSProperties)}
    >
      {doomed && <Doom />}
      <span style={fitWhole(name)}>{name}</span>
      {seat.dead && (
        <i className="spot__vote" data-spent={flag(!seat.ghostVote)}>
          <Icon name="hand" label={seat.ghostVote ? 'Dead, one vote left' : 'Dead, vote used'} />
        </i>
      )}
      {ready && (
        <i className="spot__today">
          <Icon name="check" label="Ready" />
        </i>
      )}
      {/* That somebody with a skull was nominated goes without saying. */}
      {(raised || seat.nominated || (seat.accused && !doomed)) && (
        <i className="spot__today">
          {raised && <Icon name="hand" label="Votes" />}
          {seat.nominated && <Icon name="point" label="Has nominated today" />}
          {seat.accused && !doomed && <Icon name="blade" label="Was nominated today" />}
        </i>
      )}
    </span>
  );
}

/** Where sparks rise, how long they take, when the first of them does, and how far they drift. */
const SPARKS = [
  [24, 6.4, 0.6, 0.07],
  [41, 7.8, 3.1, -0.05],
  [57, 6.9, 5.2, 0.06],
  [72, 8.3, 1.9, -0.08],
] as const;

/** A skull over a mist that never quite comes to rest. Something to look at, and nothing that asks to be looked at all the time. */
const Doom = () => (
  <>
    <i className="doom" aria-hidden="true">
      <i className="doom__mist" />
      <i className="doom__mist" />
      {SPARKS.map(([x, time, wait, drift]) => (
        <i key={x} className="doom__spark" style={{ '--x': `${x}%`, '--time': `${time}s`, '--wait': `${wait}s`, '--drift': drift } as CSSProperties} />
      ))}
    </i>
    <Icon name="skull" className="doom__skull" label="About to die" line={4} />
  </>
);

function ticker(state: PublicState): string[] {
  const alive = `${state.alive} alive`;
  switch (state.scene) {
    case 'join':
      return ['Scan the code', 'Tap your name', 'Tell nobody', `${state.join?.ready.length ?? 0} of ${state.seats.filter((s) => !s.empty).length} ready`];
    case 'lobby':
      return ['Take your seats', `${state.seats.filter((s) => !s.empty).length} at the table`, 'Scan for the characters'];
    case 'night':
      return [`Night ${state.cycle}`, 'Close your eyes', 'Not a word'];
    case 'over':
      return [state.win?.team === 'evil' ? 'Evil wins' : 'Good wins', 'Thank you for playing', 'One more?'];
    default:
      return [`Day ${state.cycle}`, alive, `${state.needed} votes to execute`, 'The dead vote once'];
  }
}

function Centre({ state }: { state: PublicState }): ReactNode {
  const { scene, vote, block } = state;
  const tally = vote ? counted(vote) : 0;
  switch (scene) {
    case 'join': {
      const count = state.seats.filter((s) => !s.empty).length;
      const done = state.join!.ready.length >= count;
      return (
        <div className="hub hub--join">
          <p className="display">
            {done ? (
              <>
                Everyone <br />
                is ready
              </>
            ) : (
              <>
                Find out <br />
                who you are
              </>
            )}
          </p>
          <Glide at="middle" className="hub__qr">
            <RollCall seats={state.seats} ready={state.join!.ready} done={done} place={place(state)} />
            <QrCode value={state.join!.url} label="QR code for joining this table" />
          </Glide>
          <p className="display">
            {done ? (
              <>
                Keep it <br />
                to yourself
              </>
            ) : (
              <>
                Everyone, <br />
                scan this
              </>
            )}
          </p>
        </div>
      );
    }
    case 'lobby':
      return (
        <div className="hub hub--lobby">
          <p className="display">
            Take <br />
            your seats
          </p>
          <Glide at="side" className="hub__qr">
            <QrCode value={state.guide} label="QR code for the character guide" />
            <p className="micro">Scan for the characters</p>
          </Glide>
        </div>
      );
    case 'night':
      return (
        <div className="hub hub--night">
          <Icon name="moon" line={2.6} />
          <p className="display">
            Close <br />
            your eyes
          </p>
          <p className="caps">
            {state.introductions ? (
              <>
                One by one, <em>see who you are</em>
              </>
            ) : (
              <>
                Night <em>{state.cycle}</em>
              </>
            )}
          </p>
        </div>
      );
    case 'news': {
      const names = (ids: readonly string[]) => ids.map((id) => nameOf(state, id)).join(', ');
      const back = state.back ?? [];
      const story = storytellerDied(state.cycle, state.news);
      const who = story ? 'The storyteller' : state.news.length > 0 ? names(state.news) : 'Nobody';
      return (
        <div className="hub">
          <p className="display hub__name" data-many={state.news.length > 2 ? '' : undefined} style={fitName(who)}>
            {who}
          </p>
          <p className="caps">
            died <em>in the night</em>
          </p>
          {story && (
            <p className="caps hub__back">
              Find the Demon <em>who killed them</em>
            </p>
          )}
          {back.length > 0 && (
            <p className="caps hub__back">
              <em>{names(back)}</em> {back.length === 1 ? 'is' : 'are'} alive again
            </p>
          )}
        </div>
      );
    }
    case 'vote':
      return vote ? (
        <div className="hub hub--vote" data-stage={vote.stage}>
          <p className="caps">
            {nameOf(state, vote.by)} <em>nominates</em>
          </p>
          <p className="display hub__name" style={fitName(nameOf(state, vote.target))}>
            {nameOf(state, vote.target)}
          </p>
          {vote.stage !== 'ready' && (
            <p className="hub__count">
              <span className="numeral" key={tally}>
                {tally}
              </span>
              <span className="caps">
                {tally >= vote.needed ? (
                  <em>enough</em>
                ) : (
                  <>
                    of <em>{vote.needed}</em>
                  </>
                )}
              </span>
            </p>
          )}
          {vote.stage === 'ready' && (
            <p className="micro">
              {vote.needed} {vote.needed === 1 ? 'vote' : 'votes'} needed
            </p>
          )}
        </div>
      ) : null;
    case 'execution':
      return (
        <div className="hub">
          <p className="display hub__name" style={fitName(state.news[0] ? nameOf(state, state.news[0]) : 'Nobody')}>
            {state.news[0] ? nameOf(state, state.news[0]) : 'Nobody'}
          </p>
          <p className="caps">
            was <em>executed</em>
          </p>
          {state.executionSurvived ? (
            <p className="caps hub__back">
              but <em>lives</em>
            </p>
          ) : (
            state.news[0] && !state.executionDied && <p className="micro">They were already dead</p>
          )}
        </div>
      );
    case 'over':
      return (
        <div className="hub">
          <p className="display hub__title tint" data-team={state.win?.team === 'evil' ? 'demon' : 'townsfolk'}>
            {state.win?.team === 'evil' ? (
              <Cut text="Evil wins" cuts={[{ at: 46, lean: 1.6, slip: 0.05, line: false }]} />
            ) : (
              <Cut text="Good wins" cuts={[{ at: 53, lean: 1.6, slip: 0.05, line: false }]} />
            )}
          </p>
          <p className="caps">{state.win?.reason}</p>
        </div>
      );
    default:
      return (
        <div className="hub">
          <p className="display hub__title">Day {state.cycle}</p>
          {state.timer && <Clock left={state.timer.left} running={state.timer.running} />}
          <p className="caps">
            {block.seat ? (
              <>
                {nameOf(state, block.seat)} <em>is about to die</em>
              </>
            ) : block.tied ? (
              <>
                A tie <em>at {block.votes}</em>
              </>
            ) : (
              <>
                {state.alive} alive, <em>{state.needed} votes to execute</em>
              </>
            )}
          </p>
          {block.seat && (
            <p className="micro">
              {block.votes} {block.votes === 1 ? 'vote' : 'votes'}. {block.votes + 1} to change that.
            </p>
          )}
        </div>
      );
  }
}

/** Counts down on its own between updates from the storyteller. */
function Clock({ left, running }: { left: number; running: boolean }) {
  const [shown, setShown] = useState(left);
  useEffect(() => {
    const end = performance.now() + left;
    setShown(left);
    if (!running) return;
    const timer = setInterval(() => setShown(Math.max(0, end - performance.now())), 200);
    return () => clearInterval(timer);
  }, [left, running]);
  return (
    <p className="numeral hub__clock" data-done={shown === 0 ? '' : undefined} data-paused={running ? undefined : ''}>
      {formatTime(shown)}
    </p>
  );
}

