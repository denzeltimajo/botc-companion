import { useEffect, useRef, useState } from 'react';
import { act, drawPool, enabledRoles, gameStore, replaceGame, setControls, undo, useGame, useSettings } from '../../app/store';
import { useHeld } from '../../app/hooks';
import { hasNominated, onTheBlock, votesNeeded, votesToBlock, wasNominated } from '../../game/day';
import { createGame, currentStep, dealBag, dealRest, rematch, startNight } from '../../game/game';
import { choiceOf, nightSteps, pairTeamOf, progress } from '../../game/night';
import { secureRng } from '../../game/random';
import { alivePlayers, knowsCharacter, players, seatById, seatName } from '../../game/seating';
import { MIN_PLAYERS, checkBag, drawRunsDry } from '../../game/setup';
import type { Game } from '../../game/types';
import { Cta, IconButton, Pill, Switch } from '../../ui/Controls';
import { Icon } from '../../ui/Icon';
import { SeatRing } from '../../ui/SeatRing';
import { AssignSheet } from './AssignSheet';
import { CardsSheet } from './CardsSheet';
import { DayDock, dayTask, tapByDay } from './DayDock';
import { GrimoireToken, type TokenFlags } from './GrimoireToken';
import { JoinSheet } from './JoinSheet';
import { NightDock } from './NightDock';
import { PassAround } from './PassAround';
import { SeatSheet } from './SeatSheet';
import { Secrets } from './Secrets';
import { editAnswer, openStore, pickTargets, tabStore } from './session';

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
    const choice = choiceOf(step);
    if (choice) {
      if (choice.notSelf && step.seats.includes(id)) return true;
      const had = answer.targets.includes(id);
      pickTargets(step, had ? answer.targets.filter((t) => t !== id) : [...answer.targets, id].slice(-choice.count));
      return true;
    }
    if (pairTeamOf(step)) {
      const had = answer.targets.includes(id);
      const targets = had ? answer.targets.filter((t) => t !== id) : [...answer.targets, id].slice(-2);
      editAnswer(step, { targets, none: false }, false, `Choose ${seatName(game, id)}`);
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
      return { awake: step.seats.includes(id), target: revealed && (answer?.targets.includes(id) ?? false) };
    }
    const today = byDay ? { nominated: hasNominated(game, id), accused: wasNominated(game, id) } : {};
    if (vote)
      return {
        ...today,
        target: vote.target === id,
        current: vote.stage === 'sweep' && vote.order[vote.cursor] === id,
        voted: vote.votes.includes(id),
        muted: !vote.order.includes(id),
      };
    if (task.kind === 'nominate')
      return {
        ...today,
        target: task.by === id,
        muted: task.by ? wasNominated(game, id) : !seatById(game, id)?.alive || hasNominated(game, id),
      };
    if (task.kind === 'shot') return { target: task.by === id || task.target === id };
    if (task.kind === 'ending') return { ...today, target: task.pick === id };
    return { ...today, target: byDay && !game.day.execution && block.seat === id };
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
          render={(seat, _i, layout) => (
            <GrimoireToken game={game} seat={seat} revealed={revealed} flags={flagsFor(seat.id)} layout={layout} onTap={() => onTap(seat.id)} onHold={() => setSeatId(seat.id)} />
          )}
        >
          <Centre game={game} revealed={revealed} />
        </SeatRing>

        <IconButton className="corner corner--tl" icon="undo" label={lastChange ? `Undo: ${lastChange}` : 'Nothing to undo'} disabled={!lastChange} onClick={undo} />
        {stage !== 'over' &&
          dealt &&
          (byDay ? (
            <button type="button" className="icon-button corner corner--tr" aria-label="Hold to see characters" data-held={held ? '' : undefined} {...hold}>
              <Icon name={held ? 'eye' : 'eye-closed'} />
            </button>
          ) : (
            <IconButton className="corner corner--tr" icon={open ? 'eye' : 'eye-closed'} label={open ? 'Cover characters' : 'Show characters'} onClick={() => openStore.set(!open)} />
          ))}
        <IconButton className="corner corner--bl" icon="pencil" label="Open seats when tapped" active={editing} onClick={() => setEditing(!editing)} />
        <IconButton className="corner corner--br" icon="phone" label="Show a card to a player" onClick={() => setCards(true)} />
      </section>

      <section className="dock" aria-label="Storyteller">
        {stage === 'night' ? (
          open ? (
            <NightDock />
          ) : (
            <Covered />
          )
        ) : stage === 'day' ? (
          <DayDock />
        ) : stage === 'over' ? (
          <OverDock game={game} />
        ) : (
          <SetupDock game={game} dealt={dealt} open={open} onPass={() => setPassing(true)} onJoin={() => setJoining(true)} onAssign={() => setAssigning(true)} />
        )}
      </section>

      {seatId && <SeatSheet id={seatId} revealed={revealed} theme={byDay ? 'day' : 'night'} onClose={() => setSeatId(null)} />}
      {cards && <CardsSheet onClose={() => setCards(false)} />}
      {passing && <PassAround onClose={() => setPassing(false)} />}
      {joining && <JoinSheet onClose={() => setJoining(false)} />}
      {assigning && <AssignSheet onClose={() => setAssigning(false)} />}
    </div>
  );
}

function Centre({ game, revealed }: { game: Game; revealed: boolean }) {
  const { stage, cycle } = game;
  const vote = game.day.vote;
  if (stage === 'day' && vote && vote.stage !== 'ready')
    return (
      <div className="centre centre--vote">
        <span className="numeral">{vote.votes.length}</span>
        <span className="micro">of {votesToBlock(game)}</span>
      </div>
    );
  if (stage === 'night') {
    const step = currentStep(game);
    const { at, of } = progress(nightSteps(game), step);
    return (
      <div className="centre">
        <span className="display">Night {cycle}</span>
        <span className="micro dim">{revealed ? `${step.type === 'character' ? 'Characters, ' : ''}${at} of ${of}` : 'Covered'}</span>
      </div>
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

function SetupDock(props: { game: Game; dealt: boolean; open: boolean; onPass: () => void; onJoin: () => void; onAssign: () => void }) {
  const { game, dealt, open, onPass, onJoin, onAssign } = props;
  const everyone = players(game);
  const missing = everyone.filter((s) => s.role === null).length;
  const unaware = everyone.filter((s) => !knowsCharacter(s)).length;

  if (everyone.length === 0)
    return (
      <div className="dock__panel">
        <h2 className="display dock__title">An empty table</h2>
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
  const onlyWho = <div className="actions">{who}</div>;
  if (!dealt)
    return (
      <div className="dock__panel">
        <h2 className="caps dock__line">
          {full ? (
            <>
              The characters <em>are picked</em>
            </>
          ) : (
            <>
              Nobody has <em>a character yet</em>
            </>
          )}
        </h2>
        <p className="dim">
          {full
            ? 'Deal them at random, or choose who gets what.'
            : 'Pick the characters, then deal them. Or choose who gets what, for example to enter what everyone drew from a real bag.'}
        </p>
        {onlyWho}
        {full ? (
          <Cta icon="dice" onClick={deal}>
            Deal <em>at random</em>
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
        <h2 className="caps dock__line">
          {missing} <em>without a character</em>
        </h2>
        <p className="dim">The others keep what they have.</p>
        {onlyWho}
        {stuck ? (
          <Cta onClick={() => tabStore.set('characters')}>
            Pick <em>characters</em>
          </Cta>
        ) : (
          <Cta icon="dice" onClick={deal}>
            Deal <em>the rest</em>
          </Cta>
        )}
      </div>
    );
  }

  const byHand = everyone.filter((s) => s.given).length;
  const noDemon = !everyone.some((s) => s.role === 'imp');
  return (
    <div className="dock__panel">
      <button type="button" className="scan-card" data-theme="day" onClick={onJoin}>
        <Icon name="qr" line={4.4} />
        <span>
          <span className="caps">
            Players scan <em>to see who they are</em>
          </span>
          <small>
            {unaware === 0
              ? 'Everyone has seen their character'
              : unaware === everyone.length
                ? 'All at once, each on their own phone'
                : `${everyone.length - unaware} of ${everyone.length} have seen theirs`}
          </small>
        </span>
      </button>
      <div className="actions">
        {who}
        <Pill icon="phone" onClick={onPass}>
          Pass the phone
        </Pill>
        {byHand < everyone.length && (
          <Pill icon="dice" onClick={() => act('Deal again', (g) => dealBag(g, drawPool(), enabledRoles(), secureRng))}>
            {byHand > 0 ? 'Deal the others again' : 'Deal again'}
          </Pill>
        )}
      </div>
      {unaware > 0 && (
        <p>
          {unaware === everyone.length
            ? 'Anyone who does not scan is shown their character by you when night one opens, while all eyes are closed.'
            : `${unaware} ${unaware === 1 ? 'player has' : 'players have'} not looked yet. You show them when night one opens, while all eyes are closed.`}
        </p>
      )}
      <p className="fine dim">Hold a seat to open it at any time. The eye covers and shows everyone.</p>
      {open ? (
        <>
          <Secrets />
          {checkBag(everyone.length, game.bag, enabledRoles()).issues.map((issue) => (
            <p key={issue} className="fine dim">
              {issue}
            </p>
          ))}
        </>
      ) : (
        <button type="button" className="covered-line micro" onClick={() => openStore.set(true)}>
          <Icon name="eye-closed" /> Characters are covered. Tap to check them.
        </button>
      )}
      <Cta
        className="cta--stay"
        icon="moon"
        disabled={noDemon || lacking > 0}
        onClick={() => {
          openStore.set(true);
          act('Begin the first night', (g) => startNight(g, enabledRoles(), secureRng));
        }}
      >
        {lacking > 0 ? (
          <>
            {lacking} more <em>to play</em>
          </>
        ) : noDemon ? (
          <>
            Nobody is <em>the Imp</em>
          </>
        ) : (
          <>
            Begin <em>night one</em>
          </>
        )}
      </Cta>
    </div>
  );
}

function OverDock({ game }: { game: Game }) {
  const reveal = useSettings((s) => s.controls.reveal);
  return (
    <div className="dock__panel">
      <h2 className="display dock__title">{game.win?.team === 'evil' ? 'Evil wins' : 'Good wins'}</h2>
      <p>
        {game.win?.reason} {alivePlayers(game).length} of {players(game).length} survived.
      </p>
      <Switch checked={reveal} onChange={(on) => setControls({ reveal: on })}>
        Show every character on the public screen
      </Switch>
      <Cta
        icon="turn"
        onClick={() => {
          replaceGame(rematch(game));
          tabStore.set('characters');
        }}
      >
        Play <em>again</em>
      </Cta>
      <div className="actions">
        <Pill
          icon="players"
          onClick={() => {
            replaceGame(createGame());
            tabStore.set('players');
          }}
        >
          New table
        </Pill>
      </div>
    </div>
  );
}

/** Covers the grimoire whenever the phone is put away or the app is opened, and at the edges of each night. */
export function useAutoCover(): void {
  const stage = useGame((g) => g.stage);
  const last = useRef(stage);
  useEffect(() => {
    // Only a real change of phase opens it. Loading the app in the middle of a night starts covered.
    if (last.current !== stage) openStore.set(stage === 'night');
    last.current = stage;
  }, [stage]);
  useEffect(() => {
    const cover = () => {
      if (document.visibilityState === 'hidden') openStore.set(false);
    };
    document.addEventListener('visibilitychange', cover);
    return () => document.removeEventListener('visibilitychange', cover);
  }, []);
}
