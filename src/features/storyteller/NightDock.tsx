import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { act, createStore, enabledRoles, setSettings, showingStore, useGame, useSettings } from '../../app/store';
import type { ShowCard } from '../../game/cards';
import { currentStep, finishStep, goToStep, overdueStep, previousStep, skipCharacters, startDay, upcomingStep } from '../../game/game';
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
  progress,
  randomTargets,
  relevantRegisters,
  truthLine,
  type Step,
} from '../../game/night';
import { pickBluffs, bluffChoices, evilLearns, BLUFF_COUNT, EVIL_INFO_FROM } from '../../game/setup';
import { secureRng } from '../../game/random';
import { rollRegisters } from '../../game/readings';
import { roleName, teamOf } from '../../game/roles';
import type { Answer, Game, RoleId } from '../../game/types';
import { Cta, IconButton, Pill, Segments, Switch } from '../../ui/Controls';
import { Icon, RoleIcon } from '../../ui/Icon';
import { RolePicker } from './RolePicker';
import { NamePills, RoleChip } from './marks';
import { editAnswer, linkStore, setTargets, showStep, stopShowing } from './session';

/** Cards that have been shown, so the main button can move on to Next. Once anything on them changes, they have not. */
const shownStore = createStore<ReadonlySet<string>>(new Set());
const shownKey = (game: Game, step: Step, cards: ShowCard[]) => `${game.id}/${game.cycle}/${step.key}/${JSON.stringify(cards)}`;
const markShown = (key: string): void => shownStore.set(new Set([...shownStore.get(), key]));

const INSTRUCTION: Partial<Record<RoleId, string>> = {
  poisoner: 'Wake them and let them choose a player.',
  monk: 'Wake them and let them choose someone other than themselves.',
  imp: 'Wake them and let them choose a player.',
  butler: 'Wake them and let them choose a master.',
  fortuneteller: 'Wake them and let them choose two players, then answer.',
  ravenkeeper: 'They died tonight. Wake them, let them choose a player, then show the character.',
  spy: 'Wake them and let them look at the Grimoire for as long as they like.',
};

export function NightDock() {
  const game = useGame((g) => g);
  const shown = shownStore.use((s) => s);
  const linked = linkStore.use((l) => l.status === 'linked');
  const showOn = useSettings((s) => s.showOn);
  const steps = nightSteps(game);
  const step = currentStep(game);
  const at = steps.findIndex((s) => s.key === step.key);
  const place = progress(steps, step);
  const answer = game.night.answers[step.key];
  const done = game.night.done.includes(step.key);
  const names = step.seats.map((id) => seatName(game, id)).join(', ');

  // Normally prepared on arrival. Changing characters by hand can land here on a step that was never visited.
  const unprepared = step.type === 'role' && !answer;
  useEffect(() => {
    if (unprepared) act(null, (g) => goToStep(g, step.key, enabledRoles(), secureRng));
  }, [unprepared, step.key]);

  // A card on the public screen belongs to whoever is awake now. Moving on, or leaving this page, takes it down.
  useEffect(() => stopShowing, [step.key]);

  const next = () =>
    act(step.type === 'character' ? `Show ${names} their character` : `Finish ${stepTitle(game, step)}`, (g) => finishStep(g, enabledRoles(), secureRng));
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

  let main: ReactNode;
  if (step.type === 'dusk')
    main = (
      <Cta onClick={next}>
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
      <header className="dock__head">
        <span className="micro">
          {step.type === 'character' ? 'Characters' : `Night ${game.cycle}`}{' '}
          <span className="dim">
            · {place.at} of {place.of}
          </span>
        </span>
        {linked && (
          <Segments
            label="Where to show cards"
            value={showOn}
            options={[
              { value: 'phone', label: <Icon name="phone" />, name: 'On this phone' },
              { value: 'screen', label: <Icon name="screen" />, name: 'On the public screen' },
            ]}
            onChange={(value) => {
              stopShowing();
              setSettings({ showOn: value });
            }}
          />
        )}
      </header>

      <div className="dock__body" key={step.key}>
        <StepHeading game={game} step={step} />
        <StepBody game={game} step={step} answer={answer} done={done} />
      </div>

      <footer className="dock__foot">
        <IconButton icon="arrow-left" label="Previous step" disabled={at === 0} onClick={() => act(null, (g) => previousStep(g, enabledRoles(), secureRng))} />
        {main}
        {step.type !== 'dawn' && step.type !== 'dusk' && (
          <IconButton
            icon={infoShown && tells ? (onScreen ? 'screen' : 'phone') : 'arrow'}
            label={infoShown && tells ? 'Show again' : 'Skip to the next step'}
            onClick={infoShown && tells ? tell : next}
          />
        )}
      </footer>
    </>
  );
}

/** The player makes a choice first, and is then told something about it. */
const pickedBy = (step: Step): boolean => step.role === 'fortuneteller' || step.role === 'ravenkeeper';

function stepTitle(game: Game, step: Step): string {
  switch (step.type) {
    case 'dusk':
      return 'dusk';
    case 'character':
      return seatName(game, step.seats[0]);
    case 'minions':
      return 'Minions';
    case 'demon':
      return 'Demon';
    case 'become':
      return 'new Demon';
    case 'dawn':
      return 'dawn';
    case 'role':
      return step.role ? roleName(step.role) : '';
  }
}

/** Night one is still showing players who they are, or is about to. */
const introducing = (game: Game): boolean => nightSteps(game).some((s) => s.type === 'character' && !game.night.done.includes(s.key));

/** With a real bag everyone has seen their character before the night begins. */
const KnowAlready = () => (
  <div className="actions">
    <Pill icon="check" onClick={() => act('Skip showing characters', (g) => skipCharacters(g, enabledRoles(), secureRng))}>
      They all know already
    </Pill>
  </div>
);

function StepHeading({ game, step }: { game: Game; step: Step }) {
  const names = step.seats.map((id) => seatName(game, id)).join(', ');
  const seat = seatById(game, step.seats[0]);
  const state = step.type === 'role' && seat ? (seat.role === 'drunk' ? 'Drunk' : isPoisoned(seat) ? 'Poisoned' : null) : null;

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
  if (step.type === 'character' && seat) {
    const shown = actingRole(seat);
    return (
      <div className="step">
        {shown && <RoleIcon role={shown} line={3.6} tint />}
        <div>
          <h2 className="caps">{names}</h2>
          <p className="step__who">
            {shown && roleName(shown)}
            {seat.role === 'drunk' && <b className="tag micro">Drunk</b>}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="step">
      {step.type === 'role' && step.role ? (
        <RoleIcon role={step.role} line={3.6} tint />
      ) : step.type === 'minions' ? (
        <span data-team="minion" className="tint">
          <Icon name="players" line={3.6} />
        </span>
      ) : (
        <RoleIcon role="imp" line={3.6} tint />
      )}
      <div>
        <h2 className="caps">{step.type === 'become' ? 'New Demon' : stepTitle(game, step)}</h2>
        <p className="step__who">
          {names}
          {state && <b className="tag micro">{state}</b>}
        </p>
      </div>
    </div>
  );
}

function StepBody({ game, step, answer, done }: { game: Game; step: Step; answer: Answer | undefined; done: boolean }) {
  const [picking, setPicking] = useState<'role' | number | null>(null);
  const name = (id: string) => seatName(game, id);

  if (step.type === 'dusk')
    return (
      <>
        {game.cycle === 1 && players(game).length < EVIL_INFO_FROM && (
          <Switch
            checked={game.tellEvil}
            onChange={(on) => act(on ? 'Tell the evil team' : 'Tell the evil team nothing', (g) => void (g.tellEvil = on))}
            note="The Demon sees the Minions, and three good characters that are not in play."
          >
            Tell the evil team anyway
          </Switch>
        )}
        {introducing(game) && <KnowAlready />}
      </>
    );
  if (step.type === 'character') {
    const seat = seatById(game, step.seats[0]);
    if (done) return <p className="dim">Done. {name(step.seats[0]!)} has seen their character.</p>;
    return (
      <>
        <p>
          Wake {name(step.seats[0]!)} and show them who they are. Go on once their eyes are closed again.
          {seat?.role === 'drunk' && seat.believes && <span className="dim"> They are the Drunk, so they see the {roleName(seat.believes)}.</span>}
        </p>
        <KnowAlready />
      </>
    );
  }
  if (step.type === 'minions') return <p>Wake them together. Show them who the Demon is{step.seats.length > 1 && ', and who the other Minions are'}.</p>;
  if (step.type === 'become') return <p>Wake them and tell them they are now the Imp. {game.night.deaths.length > 0 ? 'They do not kill tonight.' : 'They choose a player to kill right after this.'}</p>;
  if (step.type === 'demon')
    return (
      <>
        <p>Wake the Demon. Show the Minions, then three characters that are safe to claim.</p>
        <div className="chips">
          {game.bluffs.map((id, i) => (
            <RoleChip key={id} role={id} {...(done ? {} : { onClick: () => setPicking(i) })} />
          ))}
          {!done && (
            <IconButton icon="dice" label="Pick three others at random" onClick={() => act('Change bluffs', (g) => void (g.bluffs = pickBluffs(g, enabledRoles(), secureRng)))} />
          )}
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
  const truth = givesInfo(step) ? truthLine(game, step, answer) : null;
  const ready = !choice || answer.targets.length >= choice.count;
  const random = () => setTargets(step, randomTargets(game, step, secureRng), 'Choose at random');
  const showsRole = step.role === 'undertaker' || step.role === 'ravenkeeper';

  if (done) {
    // The storyteller may come back to this one: whether the Mayor dies is theirs to decide until morning.
    const made = attackAsMade(game, step, answer);
    if (made?.kind === 'mayor') return <MayorDeath game={game} answer={answer} candidates={made.candidates} onPick={(id) => act('Change who dies', (g) => moveDeath(g, step, id))} />;
    return (
      <p className="dim">
        Done. {answer.targets.length > 0 && `${answer.targets.map(name).join(' and ')}.`} {truth}
      </p>
    );
  }

  return (
    <>
      {INSTRUCTION[step.role] && !ready && <p>{INSTRUCTION[step.role]}</p>}

      {choice && (
        <div className="line">
          <p className="picked">
            {answer.targets.length === 0 ? (
              <span className="dim">Tap {choice.count === 2 ? 'two seats' : 'a seat'}, or</span>
            ) : (
              <>
                <b>{answer.targets.map(name).join(' + ')}</b>
                {!ready && <span className="dim"> and…</span>}
              </>
            )}
          </p>
          {answer.targets.length === 0 ? (
            <Pill icon="dice" onClick={random}>
              Pick at random
            </Pill>
          ) : (
            <>
              <IconButton icon="dice" label="Pick at random" onClick={random} />
              <Pill icon="close" onClick={() => setTargets(step, [], 'Clear the choice')}>
                Clear
              </Pill>
            </>
          )}
        </div>
      )}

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

      {givesInfo(step) && ready && (
        <div className="truth">
          <Segments
            label="Give true or false information"
            value={answer.truthful ? 'true' : 'false'}
            options={[
              { value: 'true', label: 'Tell the truth' },
              { value: 'false', label: 'Mislead' },
            ]}
            onChange={(value) => editAnswer(step, { truthful: value === 'true' }, true)}
          />
          {truth && <p className="dim">{truth}</p>}
        </div>
      )}
      {registers.map((which) => (
        <Pill
          key={which}
          active={answer.registers[which]}
          onClick={() => editAnswer(step, { registers: { ...answer.registers, [which]: !answer.registers[which] } }, true)}
        >
          {which === 'recluse' ? 'Recluse reads as evil' : 'Spy reads as good'}
        </Pill>
      ))}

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
