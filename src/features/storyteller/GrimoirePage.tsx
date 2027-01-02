import { useEffect, useState } from 'react';
import { act, drawPool, enabledRoles, gameStore, playAgain, setControls, undo, useGame, usePracticing, useSettings } from '../../app/store';
import { useCountdown, useHeld } from '../../app/hooks';
import { hasNominated, onTheBlock, tallyOf, votesNeeded, votesToBlock, wasNominated } from '../../game/day';
import { currentStep, dealBag, dealRest, startNight } from '../../game/game';
import { choiceOf, decisionOf, nightSteps, progress, showsTwo } from '../../game/night';
import { secureRng } from '../../game/random';
import { isDemon } from '../../game/roles';
import { isGood, knowsCharacter, players, seatById, seatName, survivors } from '../../game/seating';
import { MIN_PLAYERS, drawRunsDry } from '../../game/setup';
import type { Game } from '../../game/types';
import { Cta, IconButton, Pill, Switch } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { SeatRing } from '../../ui/SeatRing';
import { AssignSheet } from './AssignSheet';
import { CardsSheet } from './CardsSheet';
import { ChoicesSheet } from './ChoicesSheet';
import { DayDock, dayTask, tapByDay } from './DayDock';
import { GrimoireToken, type TokenFlags } from './GrimoireToken';
import { JoinSheet } from './JoinSheet';
import { Headline } from './MuteDay';
import { NightDock } from './NightDock';
import { PassAround } from './PassAround';
import { leavePractice } from './practice';
import { SeatSheet } from './SeatSheet';
import { editAnswer, endedStore, linkStore, openStore, pickTargets, tabStore, tonightStore } from './session';
import { WayBack } from './WayBack';

export function GrimoirePage() {
  const game = useGame((g) => g);
  const open = openStore.use((o) => o);
  const turn = useSettings((s) => s.turn);
  const task = dayTask.use((t) => t);
  const lastChange = gameStore.use((s) => s.past[s.past.length - 1]?.label);
  const [editing, setEditing] = useState(false);
  const [seatId, setSeatId] = useState<string | null>(null);
  const [cards, setCards] = useState(false);
  const [passing, setPassing] = useState(false);
  const [joining, setJoining] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const { held, props: hold } = useHeld();

  const { stage } = game;
  const byDay = stage === 'day';
  // By day characters only show while a finger is down. At any other time they can be left open.
  const revealed = stage === 'over' || (byDay ? held : open);
  const step = stage === 'night' ? currentStep(game) : null;
  const answer = step ? game.night.answers[step.key] : undefined;
  const stepDone = step ? game.night.done.includes(step.key) : false;
  const vote = byDay ? game.day.vote : null;
  const block = onTheBlock(game);

  const tapByNight = (id: string): boolean => {
    if (!step || !answer || stepDone || !revealed) return false;
    const choice = choiceOf(game, step);
    if (choice && choice.count > 0) {
      if (choice.blocked.includes(id)) return true;
      const had = answer.targets.includes(id);
      pickTargets(step, had ? answer.targets.filter((t) => t !== id) : [...answer.targets, id].slice(-choice.count));
      return true;
    }
    if (showsTwo(step)) {
      // Whoever has been killed is no suspect.
      if (step.role === 'sage' && step.seats.includes(id)) return true;
      const had = answer.targets.includes(id);
      const targets = had ? answer.targets.filter((t) => t !== id) : [...answer.targets, id].slice(-2);
      editAnswer(step, { targets, none: false }, false, `Choose ${seatName(game, id)}`);
      return true;
    }
    if (step.role === 'grandmother') {
      const seat = seatById(game, id);
      if (seat && !step.seats.includes(id) && (isGood(seat) || step.impaired)) editAnswer(step, { targets: [id] }, true, `Choose ${seatName(game, id)}`);
      return true;
    }
    // Nobody is awake, and the storyteller decides who it is.
    const decision = choice ? null : decisionOf(game, step, answer);
    if (decision?.options.includes(id)) {
      editAnswer(step, { pick: answer.pick === id && decision.nobody ? null : id }, false, `Choose ${seatName(game, id)}`);
      return true;
    }
    return false;
  };

  const onTap = (id: string) => {
    if (!editing) {
      if (stage === 'night' && tapByNight(id)) return;
      if (byDay && game.day.morning === 'open' && tapByDay(game, id)) return;
    }
    setSeatId(id);
  };

  const flagsFor = (id: string): TokenFlags => {
    if (stage === 'setup') {
      const seat = seatById(game, id);
      return { ready: seat !== undefined && knowsCharacter(seat) };
    }
    if (step) {
      // Covered, only whose turn it is. Who they chose would say which character they are.
      return { awake: step.seats.includes(id) && !step.quiet, target: revealed && (answer?.targets.includes(id) || (step.quiet && answer?.pick === id) || false) };
    }
    const today = byDay ? { nominated: hasNominated(game, id), accused: wasNominated(game, id), doomed: !game.day.execution && block.seat === id } : {};
    if (vote) {
      const target = vote.target === id;
      const voted = vote.votes.includes(id);
      const can = vote.order.includes(id);
      // While hands are only counted, the names to tap are those of dead players with a vote left.
      if (vote.hands !== undefined) return { ...today, target, voted, spent: voted, muted: !target && !(can && seatById(game, id)?.shownDead) };
      return { ...today, target, current: vote.stage === 'sweep' && vote.order[vote.cursor] === id, voted, muted: !can };
    }
    if (task.kind === 'nominate')
      return {
        ...today,
        target: task.by === id,
        muted: task.by ? wasNominated(game, id) : seatById(game, id)?.shownDead || hasNominated(game, id),
      };
    if (task.kind === 'shot' || task.kind === 'curse' || task.kind === 'stumble') return { target: task.by === id || task.target === id };
    if (task.kind === 'gossip' || task.kind === 'question' || task.kind === 'visit') return { target: task.by === id };
    // Now it is up to the storyteller who that is.
    if (task.kind === 'ending') return { ...today, doomed: task.pick === id };
    return today;
  };

  const dealt = players(game).some((s) => s.role !== null);

  return (
    <div className="grim grain">
      <section className="grim__table" aria-label="Seats">
        <SeatRing
          seats={game.seats}
          place={(i, n) => i / n + turn}
          {...(revealed ? { labels: { height: 28, width: 62 }, tightLabels: { height: 13, width: 40 } } : {})}
          max={112}
          min={30}
          ray={(seat) => (vote?.votes.includes(seat.id) ? 'lit' : '')}
          hand={vote && vote.stage === 'sweep' ? (vote.order[vote.cursor] ?? null) : null}
          handMs={360}
          // The count is large, and nothing should cross it.
          clearCentre={vote !== null && vote.stage !== 'ready'}
          render={(seat, _i, layout) => (
            <GrimoireToken game={game} seat={seat} revealed={revealed} flags={flagsFor(seat.id)} layout={layout} onTap={() => onTap(seat.id)} onHold={() => setSeatId(seat.id)} />
          )}
        >
          <Centre game={game} revealed={revealed} />
        </SeatRing>

        <IconButton className="corner corner--tl" icon="undo" caption="Undo" label={lastChange ? `Undo: ${lastChange}` : 'Nothing to undo'} disabled={!lastChange} onClick={undo} />
        {stage !== 'over' &&
          dealt &&
          (byDay ? (
            <button type="button" className="icon-button icon-button--named corner corner--tr" aria-label="Hold to see characters" data-held={held ? '' : undefined} {...hold}>
              <Icon name={held ? 'eye' : 'eye-closed'} />
              <span>Hold</span>
            </button>
          ) : (
            <IconButton className="corner corner--tr" icon={open ? 'eye' : 'eye-closed'} caption={open ? 'Cover' : 'Show'} label={open ? 'Cover characters' : 'Show characters'} onClick={() => openStore.set(!open)} />
          ))}
        <IconButton className="corner corner--bl" icon="pencil" caption="Edit" label="Open seats when tapped" active={editing} onClick={() => setEditing(!editing)} />
        <IconButton className="corner corner--br" icon="phone" caption="Card" label="Show a card to a player" onClick={() => setCards(true)} />
      </section>

      <section className="dock" aria-label="Storyteller">
        {stage === 'night' ? (
          // Nightfall gives nothing away, so there is no need to uncover anything for it.
          open || step?.type === 'dusk' ? (
            <NightDock />
          ) : (
            <Covered />
          )
        ) : stage === 'day' ? (
          <DayDock />
        ) : stage === 'over' ? (
          <OverDock game={game} />
        ) : (
          <SetupDock
            game={game}
            dealt={dealt}
            onPass={() => setPassing(true)}
            onJoin={() => setJoining(true)}
            onAssign={() => setAssigning(true)}
            onChoose={() => setChoosing(true)}
          />
        )}
      </section>

      {seatId && <SeatSheet id={seatId} revealed={revealed} theme={byDay ? 'day' : 'night'} onClose={() => setSeatId(null)} />}
      {cards && <CardsSheet onClose={() => setCards(false)} />}
      {passing && <PassAround onClose={() => setPassing(false)} />}
      {joining && <JoinSheet onClose={() => setJoining(false)} />}
      {assigning && <AssignSheet onClose={() => setAssigning(false)} />}
      {choosing && <ChoicesSheet onClose={() => setChoosing(false)} />}
    </div>
  );
}

function Centre({ game, revealed }: { game: Game; revealed: boolean }) {
  const { stage, cycle } = game;
  const vote = game.day.vote;
  if (stage === 'day' && vote && vote.stage !== 'ready')
    return (
      <div className="centre centre--vote">
        <span className="numeral">{tallyOf(vote)}</span>
        <span className="micro">of {votesToBlock(game)}</span>
      </div>
    );
  if (stage === 'night') {
    const step = currentStep(game);
    const { at, of } = progress(nightSteps(game), step);
    if (!revealed)
      return (
        <div className="centre">
          <span className="display">Night {cycle}</span>
          <span className="micro dim">Covered</span>
        </div>
      );
    return (
      <button type="button" className="centre" aria-label={`Night ${cycle}, ${at} of ${of}. Who wakes tonight`} onClick={() => tonightStore.set(true)}>
        <span className="display">Night {cycle}</span>
        <span className="micro dim centre__list">
          {step.type === 'character' && 'Characters, '}
          {at} of {of} <Icon name="list" />
        </span>
      </button>
    );
  }
  if (stage === 'day') {
    // Matches what the town knows until the news is out.
    const living = game.seats.filter((s) => s.kind === 'player' && !s.shownDead).length;
    return (
      <div className="centre">
        <span className="display">Day {cycle}</span>
        <span className="micro">
          {living} alive{game.day.morning === 'open' && ` · ${votesNeeded(game)} to execute`}
        </span>
      </div>
    );
  }
  if (stage === 'over')
    return (
      <div className="centre">
        <span className="display tint" data-team={game.win?.team === 'evil' ? 'demon' : 'townsfolk'}>
          {game.win?.team === 'evil' ? 'Evil wins' : 'Good wins'}
        </span>
      </div>
    );
  const count = players(game).length;
  return (
    <div className="centre">
      <span className="display">{count || 'Empty'}</span>
      <span className="micro">{count === 1 ? 'player' : count ? 'players' : 'table'}</span>
    </div>
  );
}

const Covered = () => (
  <div className="dock__panel dock__panel--covered">
    <Icon name="eye-closed" line={3} />
    <p className="caps">
      Everything <em>is covered</em>
    </p>
    <Cta quiet icon="eye" onClick={() => openStore.set(true)}>
      Carry on
    </Cta>
  </div>
);

function SetupDock(props: { game: Game; dealt: boolean; onPass: () => void; onJoin: () => void; onAssign: () => void; onChoose: () => void }) {
  const { game, dealt, onPass, onJoin, onAssign, onChoose } = props;
  const linked = linkStore.use((l) => l.status === 'linked');
  const onScreen = useSettings((s) => s.controls.scene === 'auto') && linked;
  const everyone = players(game);
  const missing = everyone.filter((s) => s.role === null).length;
  const unaware = everyone.filter((s) => !knowsCharacter(s)).length;

  if (everyone.length === 0)
    return (
      <div className="dock__panel">
        <Headline big>An empty table</Headline>
        <p>Add the people playing tonight, in the order they sit.</p>
        <Cta onClick={() => tabStore.set('players')}>
          Add <em>players</em>
        </Cta>
      </div>
    );

  const lacking = MIN_PLAYERS - everyone.length;
  const full = game.bag.length === everyone.length && lacking <= 0;
  const deal = () => act('Deal characters', (g) => dealRest(g, drawPool(), enabledRoles(), secureRng));
  const who = (
    <Pill icon="players" onClick={onAssign}>
      Who gets what
    </Pill>
  );
  const onlyWho = (
    <div className="actions">
      {who}
      <WayBack small />
    </div>
  );
  if (!dealt)
    return (
      <div className="dock__panel">
        <Headline>
          {full ? (
            <>
              Step 2: <em>hand them out</em>
            </>
          ) : (
            <>
              Step 1: <em>pick characters</em>
            </>
          )}
        </Headline>
        <p className="dim">
          {full
            ? 'The characters are picked. Now give everyone one, at random or as you like.'
            : 'After that you hand them out. With a real bag, start with who gets what, and enter what everyone has drawn.'}
        </p>
        {onlyWho}
        {full ? (
          <Cta icon="dice" onClick={deal}>
            Hand them <em>out</em>
          </Cta>
        ) : (
          <Cta onClick={() => tabStore.set('characters')}>
            Pick <em>characters</em>
          </Cta>
        )}
      </div>
    );
  if (missing > 0) {
    // The draw may use too few characters to give everyone one, or there are more in the bag than people.
    const stuck = lacking > 0 || game.bag.length > everyone.length || drawRunsDry(everyone.length, game.bag, drawPool());
    return (
      <div className="dock__panel">
        <Headline>
          {missing} <em>without a character</em>
        </Headline>
        <p className="dim">The others keep what they have.</p>
        {onlyWho}
        {stuck ? (
          <Cta onClick={() => tabStore.set('characters')}>
            Pick <em>characters</em>
          </Cta>
        ) : (
          <Cta icon="dice" onClick={deal}>
            Hand out <em>the rest</em>
          </Cta>
        )}
      </div>
    );
  }

  if (lacking > 0 || !everyone.some((s) => isDemon(s.role)))
    return (
      <div className="dock__panel">
        <Headline>
          {lacking > 0 ? (
            <>
              {lacking} more <em>to play</em>
            </>
          ) : (
            <>
              Nobody is <em>the Demon</em>
            </>
          )}
        </Headline>
        <p className="dim">{lacking > 0 ? `The game needs at least ${MIN_PLAYERS} players.` : 'There is no game without a Demon. Give somebody one.'}</p>
        {lacking > 0 ? (
          <Cta onClick={() => tabStore.set('players')}>
            Add <em>players</em>
          </Cta>
        ) : (
          <Cta icon="players" onClick={onAssign}>
            Who <em>gets what</em>
          </Cta>
        )}
      </div>
    );

  const byHand = everyone.filter((s) => s.given).length;
  const again = byHand < everyone.length && (
    <Pill icon="dice" onClick={() => act('Deal again', (g) => dealBag(g, drawPool(), enabledRoles(), secureRng))}>
      {byHand > 0 ? 'Hand out the others again' : 'Hand out again'}
    </Pill>
  );
  // What it says is the same whoever is in the game, because the phone may be lying on the table.
  if (!game.mayLook)
    return (
      <div className="dock__panel">
        <Headline>
          Step 3: <em>your choices</em>
        </Headline>
        <p>Nobody can look at their character yet.</p>
        <p className="dim">Up to you: what the Demon may claim, what some learn on the first night, and who somebody thinks they are. The app has picked, and you can change it.</p>
        <div className="actions">
          {who}
          {again}
          <WayBack small />
        </div>
        <Cta className="cta--stay" icon="eye" onClick={onChoose}>
          See <em>your choices</em>
        </Cta>
      </div>
    );

  const begin = () => act('Begin the first night', (g) => startNight(g, enabledRoles(), secureRng));
  const waitingFor = everyone.filter((s) => !knowsCharacter(s)).map((s) => seatName(game, s.id));
  return (
    <div className="dock__panel">
      <Headline>
        {unaware === 0 ? (
          <>
            Everyone <em>has looked</em>
          </>
        ) : (
          <>
            Step 4: <em>let everyone look</em>
          </>
        )}
      </Headline>
      {unaware === 0 ? (
        <p className="dim">They all know who they are. Give them a moment to read about it, then begin.</p>
      ) : (
        <p className="dim">
          {unaware === everyone.length
            ? onScreen
              ? 'The code is on the public screen. Whoever scans it sees their own character on their own phone.'
              : 'Quickest: they scan a code, and everyone sees their own character on their own phone.'
            : `${everyone.length - unaware} of ${everyone.length} have seen theirs. Still to go: ${waitingFor.length > 4 ? `${waitingFor.slice(0, 3).join(', ')} and ${waitingFor.length - 3} more` : waitingFor.join(', ')}.`}
        </p>
      )}
      {unaware > 0 && (
        <ul className="ways">
          <li>
            <button type="button" onClick={onPass}>
              <Icon name="phone" />
              <span>
                <b>Pass the phone</b>
                <small>One after the other, on this phone</small>
              </span>
              <Icon name="arrow" />
            </button>
          </li>
          <li>
            <button type="button" onClick={begin}>
              <Icon name="moon" />
              <span>
                <b>Begin night one</b>
                <small>{unaware === everyone.length ? 'You wake them one by one and show them' : `You wake ${unaware === 1 ? waitingFor[0] : `the other ${unaware}`} and show them`}</small>
              </span>
              <Icon name="arrow" />
            </button>
          </li>
        </ul>
      )}
      <div className="actions">
        <Pill icon="pencil" onClick={onChoose}>
          Your choices
        </Pill>
        {again}
        {unaware === 0 && (
          <Pill icon="qr" onClick={onJoin}>
            Players scan
          </Pill>
        )}
      </div>
      {unaware > 0 ? (
        <Cta className="cta--stay" icon="qr" onClick={onJoin}>
          Players <em>scan</em>
        </Cta>
      ) : (
        <Cta className="cta--stay" icon="moon" onClick={begin}>
          Begin <em>night one</em>
        </Cta>
      )}
    </div>
  );
}

/**
 * Whoever has just tapped to end the game may still be tapping. Two things down here would take everybody's character off the
 * public screen: the next game, which can wait, and the switch, which only has to outlast a second tap.
 */
const LOCKED_MS = 6000;
const DOUBLE_TAP_S = 2;

function OverDock({ game }: { game: Game }) {
  const reveal = useSettings((s) => s.controls.reveal);
  const wait = useCountdown(endedStore.use((at) => at) + LOCKED_MS);
  const practicing = usePracticing();
  const result = (
    <>
      <Headline big>{game.win?.team === 'evil' ? 'Evil wins' : 'Good wins'}</Headline>
      <p>
        {game.win?.reason} {survivors(game).length} of {players(game).length} survived.
      </p>
    </>
  );
  if (practicing)
    return (
      <div className="dock__panel">
        {result}
        <Cta icon="check" onClick={leavePractice}>
          Back to <em>the real table</em>
        </Cta>
      </div>
    );
  return (
    <div className="dock__panel">
      {result}
      <Switch checked={reveal} disabled={wait > LOCKED_MS / 1000 - DOUBLE_TAP_S} onChange={(on) => setControls({ reveal: on })}>
        Show every character on the public screen
      </Switch>
      <Cta
        icon="turn"
        wait={wait}
        onClick={() => {
          playAgain();
          tabStore.set('characters');
        }}
      >
        Play <em>again</em>
      </Cta>
    </div>
  );
}

/**
 * Covers the grimoire whenever the phone is put away or the app is opened, at the edges of each night, and for as long as
 * people are still closing their eyes. It opens once the storyteller says that everybody is asleep.
 */
export function useAutoCover(): void {
  const stage = useGame((g) => g.stage);
  const nightfall = useGame((g) => g.stage === 'night' && currentStep(g).type === 'dusk');
  useEffect(() => openStore.set(false), [stage]);
  useEffect(() => {
    if (nightfall) openStore.set(false);
  }, [nightfall]);
  useEffect(() => {
    const cover = () => {
      if (document.visibilityState === 'hidden') openStore.set(false);
    };
    document.addEventListener('visibilitychange', cover);
    return () => document.removeEventListener('visibilitychange', cover);
  }, []);
}
