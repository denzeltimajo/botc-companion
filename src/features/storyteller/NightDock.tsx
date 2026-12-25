import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { act, createStore, enabledRoles, setSettings, showingStore, useGame, useSettings } from '../../app/store';
import type { ShowCard } from '../../game/cards';
import { choosesFirst, cueFor, effectOf, explain, recap, skipNote, wasSkipped, type Phase } from '../../game/coach';
import { currentStep, finishStep, goToStep, overdueStep, previousStep, skipCharacters, skipStep, startDay, unskipStep, upcomingStep } from '../../game/game';
import { actingRole, aliveDemon, isPoisoned, players, seatById, seatName } from '../../game/seating';
import {
  attackAsMade,
  attackOf,
  cardsFor,
  choiceOf,
  commitStep,
  givesInfo,
  isWaiting,
  moveDeath,
  nightSteps,
  pairTeamOf,
  randomTargets,
  relevantRegisters,
  stepName,
  type Step,
} from '../../game/night';
import { pickBluffs, bluffChoices, evilLearns, BLUFF_COUNT, EVIL_INFO_FROM } from '../../game/setup';
import { secureRng } from '../../game/random';
import { rollRegisters } from '../../game/readings';
import { roleName, teamOf } from '../../game/roles';
import type { Answer, Game } from '../../game/types';
import { Cta, IconButton, Pill, Segments, Sheet, Switch } from '../../ui/Controls';
import { Icon, RoleIcon, type IconName } from '../../ui/Icon';
import { AboutSheet, TonightSheet, topicOf, type Topic } from './About';
import { RolePicker } from './RolePicker';
import { NamePills, RoleChip } from './marks';
import { editAnswer, openStore, setTargets, showStep, stopShowing, tonightStore, useScreenLinked } from './session';

/** Cards that have been shown, so the main button can move on to Next. Once anything on them changes, they have not. */
const shownStore = createStore<ReadonlySet<string>>(new Set());
const shownKey = (game: Game, step: Step, cards: ShowCard[]) => `${game.id}/${game.cycle}/${step.key}/${JSON.stringify(cards)}`;
const markShown = (key: string): void => shownStore.set(new Set([...shownStore.get(), key]));

export function NightDock() {
  const game = useGame((g) => g);
  const shown = shownStore.use((s) => s);
  const linked = useScreenLinked();
  const showOn = useSettings((s) => s.showOn);
  const steps = nightSteps(game);
  const step = currentStep(game);
  const at = steps.findIndex((s) => s.key === step.key);
  const answer = game.night.answers[step.key];
  const done = game.night.done.includes(step.key);
  const skipped = wasSkipped(game, step.key);
  const names = step.seats.map((id) => seatName(game, id)).join(', ');
  const [sheet, setSheet] = useState<'skip' | Topic | null>(null);
  const listing = tonightStore.use((open) => open);
  useEffect(() => {
    setSheet(null);
    return () => tonightStore.set(false);
  }, [step.key]);

  // Normally prepared on arrival. Changing characters by hand can land here on a step that was never visited.
  const unprepared = step.type === 'role' && !answer;
  useEffect(() => {
    if (unprepared) act(null, (g) => goToStep(g, step.key, enabledRoles(), secureRng));
  }, [unprepared, step.key]);

  // A card on the public screen belongs to whoever is awake now. Moving on, or leaving this page, takes it down.
  useEffect(() => stopShowing, [step.key]);

  const next = () =>
    act(step.type === 'character' ? `Show ${names} their character` : `Finish ${stepTitle(game, step)}`, (g) => finishStep(g, enabledRoles(), secureRng));
  // Characters have been covered until now, while the town could still look.
  const begin = () => {
    openStore.set(true);
    next();
  };
  // What the Demon does can wake somebody else, so the button says what comes after it has been done.
  const upcoming = useMemo(() => {
    if (step.role !== 'imp' || step.type !== 'role' || game.night.done.includes(step.key)) return upcomingStep(game, step);
    const after = structuredClone(game);
    commitStep(after, step);
    return upcomingStep(after, step);
  }, [game, step.key]);
  const missed = step.type === 'dawn' ? overdueStep(game) : undefined;

  const answers = cardsFor(game, step, answer).filter((c) => c.kind !== 'choose');
  const tells = answers.length > 0;
  const waiting = !done && isWaiting(step, answer);
  const infoKey = shownKey(game, step, answers);
  const infoShown = shown.has(infoKey) || done;
  const onScreen = showOn === 'screen' && linked;
  const showing = showingStore.use((s) => (s?.step === step.key ? s : null));
  // The question is up on the public screen, and the player is pointing. The storyteller's part is to tap those seats.
  const asking = showing?.on === 'screen' && showing.part === 'question';
  // Some players are shown several things. The main button goes through all of them before it moves on to the next player.
  const told = showing?.part === 'answer' ? showing : null;
  const upNext = told?.on === 'screen' ? told.cards[told.index + 1] : undefined;
  const everything = told && told.index === told.cards.length - 1 ? shownKey(game, step, told.cards) : null;
  useEffect(() => {
    if (everything) markShown(everything);
  }, [everything]);

  const tell = () => showStep(step, 'answer');

  // What to do in the room, right above the button that goes with it.
  const telling = tells && !infoShown;
  const phase: Phase = waiting || (telling && !choosesFirst(step)) ? 'wake' : telling ? 'tell' : 'sleep';
  const cue = missed || done ? null : waiting && asking ? 'The screen marks every seat you tap.' : cueFor(game, step, phase);
  const cueIcon: IconName = waiting && asking ? 'screen' : phase === 'wake' ? 'eye' : phase === 'tell' ? (onScreen ? 'screen' : 'phone') : 'eye-closed';

  let main: ReactNode;
  if (step.type === 'dusk')
    main = (
      <Cta onClick={begin}>
        Everyone <em>is asleep</em>
      </Cta>
    );
  else if (missed)
    main = (
      <Cta onClick={() => act(null, (g) => goToStep(g, missed.key, enabledRoles(), secureRng))}>
        Next: <em>{stepTitle(game, missed)}</em>
      </Cta>
    );
  else if (step.type === 'dawn')
    main = (
      <Cta icon="dawn" onClick={() => act('Wake everyone', startDay)}>
        Wake <em>everyone</em>
      </Cta>
    );
  else if (told && upNext)
    main = (
      <Cta icon="screen" onClick={() => showingStore.set({ ...told, index: told.index + 1 })}>
        Show <em>{upNext.kind === 'roles' ? `${upNext.roles.length} not in play` : 'the Minions'}</em>
      </Cta>
    );
  else if (waiting && asking)
    main = (
      <p className="cta cta--quiet caps" role="status">
        <span>
          Tap who <em>{names}</em> points at
        </span>
        <Icon name="point" />
      </p>
    );
  else if (waiting)
    main = (
      <Cta icon={onScreen ? 'screen' : 'hand'} onClick={() => showStep(step, 'question')}>
        {onScreen ? (
          <>
            Ask <em>{names}</em>
          </>
        ) : (
          <>
            Let <em>{names}</em> choose
          </>
        )}
      </Cta>
    );
  else if (tells && !infoShown)
    main = (
      <Cta icon={onScreen ? 'screen' : 'phone'} onClick={tell}>
        {pickedBy(step) ? (
          <>
            Show <em>result</em>
          </>
        ) : (
          <>
            Show <em>{names}</em>
          </>
        )}
      </Cta>
    );
  else
    main = (
      <Cta onClick={next}>
        Next: <em>{stepTitle(game, upcoming)}</em>
      </Cta>
    );

  return (
    <>
      {linked && (
        <header className="dock__head">
          <span className="micro dim">Show cards on</span>
          <Segments
            label="Where to show cards"
            value={showOn}
            options={[
              { value: 'phone', label: 'Phone', name: 'Cards on this phone' },
              { value: 'screen', label: 'Screen', name: 'Cards on the public screen' },
            ]}
            onChange={(value) => {
              stopShowing();
              setSettings({ showOn: value, asked: true });
            }}
          />
        </header>
      )}

      <div className="dock__body" key={step.key}>
        <StepHeading game={game} step={step} onAsk={setSheet} />
        {step.type === 'dusk' && (
          <div className="actions">
            <Pill icon="eye" onClick={() => tonightStore.set(true)}>
              Who wakes tonight
            </Pill>
            {introducing(game) && <KnowAlready />}
          </div>
        )}
        <StepBody game={game} step={step} answer={answer} done={done} skipped={skipped} />
      </div>

      <footer className="dock__foot">
        {cue && (
          <p className="dock__cue" role="status">
            <Icon name={cueIcon} />
            <span>{cue}</span>
          </p>
        )}
        <IconButton icon="arrow-left" caption="Back" label="Previous step" disabled={at === 0} onClick={() => act(null, (g) => previousStep(g, enabledRoles(), secureRng))} />
        {main}
        {infoShown && tells && !skipped ? (
          <IconButton icon={onScreen ? 'screen' : 'phone'} caption="Again" label="Show again" onClick={tell} />
        ) : (
          (waiting || telling) && !told && <IconButton icon="arrow" caption="Skip" label="Skip this turn" onClick={() => setSheet('skip')} />
        )}
      </footer>

      {listing && <TonightSheet game={game} now={step.key} onClose={() => tonightStore.set(false)} />}
      {sheet === 'skip' && (
        <Sheet title={<>Skip <em>{step.type === 'character' ? names : stepTitle(game, step)}?</em></>} onClose={() => setSheet(null)}>
          <div className="stack">
            <p>{skipNote(game, step)}</p>
            <Cta onClick={() => act(`Skip ${stepTitle(game, step)}`, (g) => skipStep(g, enabledRoles(), secureRng))}>
              Skip <em>this turn</em>
            </Cta>
            {/* With fingers, a nod, or a real grimoire. That counts as told, and is written down as such. */}
            {telling && (
              <Cta quiet icon="check" onClick={next}>
                Done <em>without the app</em>
              </Cta>
            )}
          </div>
        </Sheet>
      )}
      {sheet !== null && typeof sheet === 'object' && <AboutSheet game={game} topic={sheet} onClose={() => setSheet(null)} />}
    </>
  );
}

/** The player makes a choice first, and is then told something about it. */
const pickedBy = (step: Step): boolean => step.role === 'fortuneteller' || step.role === 'ravenkeeper';

const stepTitle = (game: Game, step: Step): string => (step.type === 'character' ? seatName(game, step.seats[0]) : stepName(step));

/** Night one is still showing players who they are, or is about to. */
const introducing = (game: Game): boolean => nightSteps(game).some((s) => s.type === 'character' && !game.night.done.includes(s.key));

/** With a real bag everyone has seen their character before the night begins. */
const KnowAlready = () => (
  <Pill icon="check" onClick={() => act('Skip showing characters', (g) => skipCharacters(g, enabledRoles(), secureRng))}>
    They all know already
  </Pill>
);

function StepHeading({ game, step, onAsk }: { game: Game; step: Step; onAsk: (topic: Topic) => void }) {
  const names = step.seats.map((id) => seatName(game, id)).join(', ');
  const seat = seatById(game, step.seats[0]);

  if (step.type === 'dusk')
    return (
      <>
        <h2 className="display dock__title">Close your eyes</h2>
        <p>
          Ask everyone to close their eyes, and wait until the table is quiet.
          {introducing(game) && ' Then you wake them one at a time to show them who they are.'}
          {game.cycle === 1 && !evilLearns(game) && ' With fewer than seven players, the Demon and Minions normally learn nothing tonight.'}
        </p>
      </>
    );
  if (step.type === 'dawn')
    return (
      <>
        <h2 className="display dock__title">First light</h2>
        <p>
          {game.night.deaths.length === 0
            ? 'Nobody died tonight.'
            : `Died tonight: ${game.night.deaths.map((id) => seatName(game, id)).join(', ')}.`}
          {!aliveDemon(game) && ' The Demon is dead.'}
        </p>
      </>
    );

  const character = step.type === 'character' && seat ? actingRole(seat) : null;
  const role = step.type === 'role' ? step.role : step.type === 'minions' ? null : step.type === 'character' ? character : 'imp';
  const state = !seat ? null : seat.role === 'drunk' ? 'Drunk' : step.type === 'role' && isPoisoned(seat) ? 'Poisoned' : null;
  const topic: Topic | null = step.type === 'minions' || step.type === 'demon' ? { kind: step.type } : role ? topicOf(role, seat?.id) : null;
  return (
    <div className="step">
      {role ? (
        <RoleIcon role={role} line={3.6} tint />
      ) : (
        <span data-team="minion" className="tint">
          <Icon name="players" line={3.6} />
        </span>
      )}
      <div>
        <h2 className="caps">{character ? names : stepTitle(game, step)}</h2>
        <p className="step__who">
          {character ? roleName(character) : names}
          {state && <b className="tag micro">{state}</b>}
        </p>
      </div>
      {topic && <IconButton className="step__about" icon="help" caption="About" label="What to know about this" onClick={() => onAsk(topic)} />}
    </div>
  );
}

function StepBody({ game, step, answer, done, skipped }: { game: Game; step: Step; answer: Answer | undefined; done: boolean; skipped: boolean }) {
  const [picking, setPicking] = useState<'role' | number | null>(null);
  const name = (id: string) => seatName(game, id);
  const linked = useScreenLinked();
  const onScreen = useSettings((s) => s.showOn) === 'screen' && linked;

  if (step.type === 'dawn') return null;
  if (step.type === 'dusk')
    return game.cycle === 1 && players(game).length < EVIL_INFO_FROM ? (
      <Switch
        checked={game.tellEvil}
        onChange={(on) => act(on ? 'Tell the evil team' : 'Tell the evil team nothing', (g) => void (g.tellEvil = on))}
        note="The Demon sees the Minions, and three good characters that are not in play."
      >
        Tell the evil team anyway
      </Switch>
    ) : null;
  if (skipped)
    return (
      <>
        <p className="dim">Skipped. {skipNote(game, step)}</p>
        <Pill icon="undo" onClick={() => act('Do it after all', (g) => unskipStep(g, step.key))}>
          Wake them after all
        </Pill>
      </>
    );
  // The storyteller may come back to this one: whether the Mayor dies is theirs to decide until morning.
  const made = done && answer ? attackAsMade(game, step, answer) : null;
  if (made?.kind === 'mayor' && answer) return <MayorDeath game={game} answer={answer} candidates={made.candidates} onPick={(id) => act('Change who dies', (g) => moveDeath(g, step, id))} />;
  if (done) return <p className="dim">Done. {recap(game, step, answer)}</p>;

  if (step.type === 'character') {
    const seat = seatById(game, step.seats[0]);
    return (
      <>
        {seat?.role === 'drunk' && seat.believes && (
          <p>
            They are the Drunk, so they are shown the {roleName(seat.believes)}. <span className="dim">They must never find out.</span>
          </p>
        )}
        <div className="actions">
          <KnowAlready />
        </div>
      </>
    );
  }
  if (step.type === 'minions') return null;
  if (step.type === 'become') return <p>{game.night.deaths.length > 0 ? 'They do not kill tonight.' : 'Right after this, they choose a player to kill.'}</p>;
  if (step.type === 'demon')
    return (
      <>
        <p>Nobody has these three, so the Demon can safely claim to be one of them.</p>
        <div className="chips">
          {game.bluffs.map((id, i) => (
            <RoleChip key={id} role={id} onClick={() => setPicking(i)} />
          ))}
          <Pill icon="dice" onClick={() => act('Change bluffs', (g) => void (g.bluffs = pickBluffs(g, enabledRoles(), secureRng)))}>
            Others
          </Pill>
        </div>
        {typeof picking === 'number' && (
          <RolePicker
            title="Safe to claim"
            value={game.bluffs[picking] ?? null}
            options={(id) => bluffChoices(game, enabledRoles()).includes(id)}
            onClose={() => setPicking(null)}
            onPick={(id) => {
              act('Change bluff', (g) => {
                const swap = g.bluffs.indexOf(id);
                if (swap >= 0) g.bluffs[swap] = g.bluffs[picking]!;
                g.bluffs[picking] = id;
                g.bluffs = g.bluffs.slice(0, BLUFF_COUNT);
              });
              setPicking(null);
            }}
          />
        )}
      </>
    );
  if (step.type !== 'role' || !step.role || !answer) return null;

  const choice = choiceOf(step);
  const pair = pairTeamOf(step);
  const registers = relevantRegisters(game, step, answer);
  const reason = givesInfo(step) ? explain(game, step, answer) : null;
  const effect = effectOf(game, step, answer);
  const ready = !choice || answer.targets.length >= choice.count;
  const random = () => setTargets(step, randomTargets(game, step, secureRng), 'Choose at random');
  const showsRole = step.role === 'undertaker' || step.role === 'ravenkeeper';

  return (
    <>
      {choice && answer.targets.length === 0 && (
        <>
          <p className="picked">
            Tap {choice.count === 2 ? 'both seats' : 'the seat'} they point at{onScreen ? '.' : ', or let them tap on your phone.'}
          </p>
          {/* Only for somebody who really cannot decide. The choice is the player's, so this must not look like the way to do it. */}
          <button type="button" className="aside" onClick={random}>
            <Icon name="dice" /> They cannot decide? <span>Pick for them</span>
          </button>
        </>
      )}
      {choice && answer.targets.length > 0 && (
        <div className="line">
          <p className="picked">
            <b>{answer.targets.map(name).join(' + ')}</b>
            {!ready && <span className="dim"> and…</span>}
          </p>
          <Pill icon="close" onClick={() => setTargets(step, [], 'Clear the choice')}>
            Clear
          </Pill>
        </div>
      )}
      {effect && ready && <p className="dim">{effect}</p>}

      {pair && (
        <>
          <div className="line">
            {answer.none ? <p className="picked">Show that there are no Outsiders</p> : <RoleChip role={answer.role} onClick={() => setPicking('role')} />}
            <Pill icon="dice" onClick={() => editAnswer(step, { registers: rollRegisters(secureRng) }, true, 'Pick again')}>
              Another
            </Pill>
          </div>
          {!answer.none && (
            <p className="picked">
              <b>{answer.targets.map(name).join(' or ') || 'Nobody yet'}</b> <span className="dim">Tap seats to change.</span>
            </p>
          )}
          {step.role === 'librarian' && (
            <Pill active={answer.none} onClick={() => editAnswer(step, answer.none ? {} : { none: true, role: null, targets: [] }, answer.none)}>
              No Outsiders
            </Pill>
          )}
        </>
      )}

      {answer.number !== null && (step.role === 'chef' || step.role === 'empath') && (
        <Segments
          big
          label="Number to show"
          value={answer.number}
          options={(step.role === 'empath' ? [0, 1, 2] : [0, 1, 2, 3]).map((n) => ({ value: n, label: n }))}
          onChange={(number) => editAnswer(step, { number }, false)}
        />
      )}
      {step.role === 'fortuneteller' && answer.yes !== null && (
        <Segments
          big
          label="Answer to show"
          value={answer.yes ? 'yes' : 'no'}
          options={[
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
          ]}
          onChange={(value) => editAnswer(step, { yes: value === 'yes' }, false)}
        />
      )}
      {showsRole && ready && <RoleChip role={answer.role} onClick={() => setPicking('role')} />}

      {step.role === 'imp' && ready && <AttackResult game={game} step={step} answer={answer} />}

      {reason && (
        <div className="truth" data-false={reason.right ? undefined : ''} role="note">
          {reason.text}{' '}
          <button type="button" onClick={() => editAnswer(step, { truthful: !reason.right }, true)}>
            {reason.right ? 'Mislead them instead' : 'Tell the truth instead'}
          </button>
        </div>
      )}
      {registers.map((which) => {
        const seat = players(game).find((s) => s.role === which)!;
        return (
          <Switch
            key={which}
            checked={answer.registers[which]}
            onChange={(on) => editAnswer(step, { registers: { ...answer.registers, [which]: on } }, true)}
          >
            Let {name(seat.id)}, the {roleName(which)}, pass for {which === 'recluse' ? 'evil' : 'good'}
          </Switch>
        );
      })}

      {picking === 'role' && (
        <RolePicker
          title="Show this character"
          value={answer.role}
          options={(id) => (pair ? teamOf(id) === pair : true)}
          onClose={() => setPicking(null)}
          onPick={(role) => {
            editAnswer(step, { role, none: false }, false);
            setPicking(null);
          }}
        />
      )}
    </>
  );
}

/** The Mayor was attacked. The storyteller may let somebody else die for them. */
function MayorDeath({ game, answer, candidates, onPick }: { game: Game; answer: Answer; candidates: string[]; onPick: (id: string) => void }) {
  const mayor = answer.targets[0]!;
  const dies = answer.bounce ?? mayor;
  const name = (id: string) => seatName(game, id);
  const raven = seatById(game, dies);
  return (
    <>
      <p>
        {name(mayor)} is the Mayor. <b>{answer.bounce ? `${name(dies)} dies instead.` : `${name(dies)} dies.`}</b> <span className="dim">Tap a name to change who dies.</span>
        {raven && actingRole(raven) === 'ravenkeeper' && <span className="dim"> {name(dies)} is the Ravenkeeper, and is woken for it.</span>}
      </p>
      <NamePills label="Who dies" ids={[mayor, ...candidates]} value={dies} name={name} onPick={onPick} />
    </>
  );
}

function AttackResult({ game, step, answer }: { game: Game; step: Step; answer: Answer }) {
  const attack = attackOf(game, step, answer);
  const target = answer.targets[0]!;
  const name = (id: string) => seatName(game, id);
  if (!attack) return null;
  if (attack.kind === 'dies')
    return (
      <p>
        <b>{name(target)}</b> dies.
      </p>
    );
  if (attack.kind === 'none')
    return (
      <p>
        Nobody dies.{' '}
        {
          {
            impaired: 'The Imp is poisoned.',
            dead: `${name(target)} is already dead.`,
            protected: `The Monk is protecting ${name(target)}.`,
            soldier: `${name(target)} is the Soldier.`,
          }[attack.why]
        }
      </p>
    );
  if (attack.kind === 'mayor') return <MayorDeath game={game} answer={answer} candidates={attack.candidates} onPick={(id) => editAnswer(step, { bounce: id === target ? null : id }, false)} />;
  return (
    <>
      <p>
        <b>{name(target)}</b> dies.{' '}
        {answer.heir ? (
          <>
            <b>{name(answer.heir)}</b> becomes the Imp{attack.forced && ', because the Scarlet Woman always takes over'}.
          </>
        ) : (
          'No Minion is left to take over, so good wins.'
        )}
      </p>
      {attack.heirs.length > 1 && <NamePills label="Who becomes the Imp" ids={attack.heirs} value={answer.heir} name={name} onPick={(id) => editAnswer(step, { heir: id }, false)} />}
    </>
  );
}
