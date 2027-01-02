import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { act, createStore, enabledRoles, showingStore, useGame } from '../../app/store';
import { actOf, flawIn, isGiven, namesOf, type Act, type Outcome } from '../../game/acts';
import { pukkaOutcome } from '../../game/acts/demons';
import type { ShowCard } from '../../game/cards';
import { choosesFirst, cueFor, effectOf, explain, recap, skipNote, wasSkipped, type Phase } from '../../game/coach';
import { currentStep, finishStep, goToStep, overdueStep, previousStep, skipCharacters, skipStep, startDay, unskipStep, upcomingStep } from '../../game/game';
import { actingRole, aliveDemon, chosenBy, disguiseOf, isDupe, isMistaken, isThe, players, seatById, seatName, weaknessOf } from '../../game/seating';
import {
  attackOf,
  canName,
  cardsFor,
  choiceOf,
  commitStep,
  decisionOf,
  givesInfo,
  isWaiting,
  mayorAttacked,
  mayorWasAttacked,
  moveDeath,
  namesCharacter,
  nightSteps,
  outcomeOf,
  pairTeamOf,
  randomTargets,
  relevantRegisters,
  showsTwo,
  stepName,
  type Step,
} from '../../game/night';
import { pickBluffs, evilLearns, EVIL_INFO_FROM } from '../../game/setup';
import { secureRng } from '../../game/random';
import { rollRegisters } from '../../game/readings';
import { alignmentOf, roleName, teamOf } from '../../game/roles';
import type { Answer, Game } from '../../game/types';
import { Cta, IconButton, Pill, Segments, Sheet, Switch } from '../../ui/Controls';
import { Icon, RoleIcon, type IconName } from '../../ui/Icon';
import { AboutSheet, TonightSheet, topicOf, type Topic } from './About';
import { RolePicker } from './RolePicker';
import { BluffPicker, GiftPicker } from './pickers';
import { NamePills, RoleChip } from './marks';
import { ask, editAnswer, isQuestion, openStore, passTonight, pickGuess, placeCards, setTargets, showAnswer, stopShowing, tonightStore, useQuestion, useScreenLinked } from './session';

/** Cards that have been shown, so the main button can move on to Next. Once anything on them changes, they have not. */
const shownStore = createStore<ReadonlySet<string>>(new Set());
const shownKey = (game: Game, step: Step, cards: ShowCard[]) => `${game.id}/${game.cycle}/${step.key}/${JSON.stringify(cards)}`;
const markShown = (key: string): void => shownStore.set(new Set([...shownStore.get(), key]));

export function NightDock() {
  const game = useGame((g) => g);
  const shown = shownStore.use((s) => s);
  const linked = useScreenLinked();
  const steps = nightSteps(game);
  const step = currentStep(game);
  const { question, place, onScreen, tapping } = useQuestion(game, step);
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
  // Whatever happens in this turn can wake somebody else, so the button says what comes after it has been done.
  const upcoming = useMemo(() => {
    if (step.type !== 'role' || game.night.done.includes(step.key)) return upcomingStep(game, step);
    const after = structuredClone(game);
    commitStep(after, step);
    return upcomingStep(after, step);
  }, [game, step.key]);
  const missed = step.type === 'dawn' ? overdueStep(game) : undefined;

  const answers = cardsFor(game, step, answer, enabledRoles()).filter((c) => !isQuestion(c));
  const tells = answers.length > 0;
  const waiting = !done && isWaiting(game, step, answer);
  // A character is missing, and nothing else.
  const naming = waiting && question === 'character';
  const infoKey = shownKey(game, step, answers);
  const infoShown = shown.has(infoKey) || done;
  const showing = showingStore.use((s) => (s?.step === step.key ? s : null));
  // The question is up on the public screen, and the player is pointing. The storyteller's part is to tap those seats.
  const asking = onScreen && showing?.on === 'screen' && showing.part === 'question';
  // Without the public screen they point at somebody in the room. There is nothing to show them before it comes to the character.
  const pointing = waiting && !naming && !onScreen && namesCharacter(step);
  // Some players are shown several things. The main button goes through all of them before it moves on to the next player.
  const told = showing?.part === 'answer' ? showing : null;
  const upNext = told?.on === 'screen' ? told.cards[told.index + 1] : undefined;
  const everything = told && told.index === told.cards.length - 1 ? shownKey(game, step, told.cards) : null;
  useEffect(() => {
    if (everything) markShown(everything);
  }, [everything]);

  const tell = () => showAnswer(step);

  // What to do in the room, right above the button that goes with it.
  const telling = tells && !infoShown;
  const phase: Phase = waiting || (telling && !choosesFirst(game, step)) ? 'wake' : telling ? 'tell' : 'sleep';
  const cue = missed || done ? null : waiting && asking ? (naming ? 'The screen marks the character you tap.' : 'The screen marks every seat you tap.') : cueFor(game, step, phase, tapping);
  const cueIcon: IconName = waiting && asking ? 'screen' : phase === 'wake' ? (naming && tapping && answer?.targets.length ? 'phone' : 'eye') : phase === 'tell' ? (onScreen ? 'screen' : 'phone') : 'eye-closed';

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
        Show <em>{nameOfCard(upNext)}</em>
      </Cta>
    );
  else if (waiting && (asking || pointing))
    main = (
      <p className="cta cta--quiet caps" role="status">
        <span>
          {naming ? 'Tap the character' : 'Tap who'} <em>{names}</em> points at
        </span>
        <Icon name="point" />
      </p>
    );
  else if (waiting)
    main = (
      <Cta icon={onScreen ? 'screen' : naming ? 'phone' : 'hand'} onClick={() => ask(step)}>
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
        {choosesFirst(game, step) ? (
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
          <span className="micro dim">{question === 'character' ? 'Character list on' : 'Show cards on'}</span>
          <Segments
            label="Where to show cards"
            value={place}
            options={[
              { value: 'phone', label: 'Phone', name: 'Cards on this phone' },
              { value: 'screen', label: 'Screen', name: 'Cards on the public screen' },
            ]}
            onChange={(value) => placeCards(question, value)}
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

/** What comes next for somebody who is shown several things. */
const nameOfCard = (card: ShowCard): string =>
  card.kind === 'roles'
    ? `${card.roles.length} not in play`
    : card.kind === 'role'
      ? 'their other ability'
      : card.kind === 'seats' && (card.role === 'lunatic' || card.role === 'marionette')
        ? `the ${roleName(card.role)}`
        : card.kind === 'seats' && /Lunatic/.test(card.lead)
          ? 'whom they chose'
          : 'the Minions';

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
  const role = step.type === 'minions' ? null : step.type === 'character' ? character : step.type === 'demon' ? (seat?.role ?? 'imp') : step.role;
  // Their turn as somebody else: a Demon with a Boffin, or a Philosopher.
  const given = seat !== undefined && isGiven(step, seat);
  const weak = step.type === 'role' ? flawIn(game, step) : null;
  const dupe = seat?.role && (isDupe(seat) || (seat.role === 'lunatic' && step.type === 'character')) ? roleName(seat.role) : null;
  const state = dupe ?? (weak === 'drunk' ? 'Drunk' : weak === 'poisoned' ? 'Poisoned' : weak ? 'No effect' : given && seat.role ? roleName(seat.role) : null);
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
          {/* Nothing is wrong with a Philosopher who does what they have chosen. */}
          {state && (
            <b className="tag micro" data-fine={given && !weak && !dupe && seat.role === 'philosopher' ? '' : undefined}>
              {state}
            </b>
          )}
        </p>
      </div>
      {topic && <IconButton className="step__about" icon="help" caption="About" label="What to know about this" onClick={() => onAsk(topic)} />}
    </div>
  );
}

function StepBody({ game, step, answer, done, skipped }: { game: Game; step: Step; answer: Answer | undefined; done: boolean; skipped: boolean }) {
  const [picking, setPicking] = useState<'role' | 'guess' | 'gift' | { at: number } | number | null>(null);
  const name = (id: string) => seatName(game, id);
  const { onScreen, tapping } = useQuestion(game, step);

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
  const made = done && answer ? mayorWasAttacked(game, step, answer) : null;
  if (made && answer) return <MayorDeath game={game} answer={answer} {...made} onPick={(id) => act('Change who dies', (g) => moveDeath(g, step, id))} />;
  if (done) return <p className="dim">Done. {recap(game, step, answer)}</p>;

  if (step.type === 'character') {
    const seat = seatById(game, step.seats[0]);
    return (
      <>
        {seat && isMistaken(seat) && seat.believes && (
          <p>
            They are the {roleName(seat.role!)}, so they are shown the {roleName(seat.believes)}. <span className="dim">They must never find out.</span>
          </p>
        )}
        <div className="actions">
          <KnowAlready />
        </div>
      </>
    );
  }
  if (step.type === 'minions') return null;
  if (step.type === 'become') return <p>{nightSteps(game).some((s) => s.type === 'role' && s.seats[0] === step.seats[0] && !game.night.done.includes(s.key)) ? 'Right after this, they choose a player.' : 'They do not kill tonight.'}</p>;
  if (step.type === 'fooled') return <Fooled game={game} />;
  if (step.type === 'gift')
    return (
      <>
        <p>The Demon can do what this character does as well. If you change it, do so before they see it.</p>
        <div className="chips">
          <RoleChip role={game.gift ?? null} onClick={() => setPicking('gift')} />
        </div>
        {picking === 'gift' && <GiftPicker onClose={() => setPicking(null)} />}
      </>
    );
  if (step.type === 'turned') return <p>The {roleName(seatById(game, step.seats[0])?.role ?? 'goon')} joins whoever is the first to choose them. That player is drunk until tomorrow evening.</p>;
  if (step.type === 'stopped') return <Outcomes lines={stoppedOutcome(game, step)} />;
  if (step.type === 'report') return <Chosen game={game} step={step} />;
  if (step.type === 'demon' && !evilLearns(game)) return <p>With fewer than seven players that is all they learn tonight.</p>;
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
        {typeof picking === 'number' && <BluffPicker index={picking} onClose={() => setPicking(null)} />}
      </>
    );
  if (step.type !== 'role' || !step.role || !answer) return null;

  const choice = choiceOf(game, step);
  const pair = pairTeamOf(step);
  const registers = relevantRegisters(game, step, answer);
  const reason = givesInfo(step) ? explain(game, step, answer) : null;
  const effect = effectOf(game, step, answer);
  const count = choice?.count ?? 0;
  // They have pointed at somebody, and it goes on: who is that?
  const guessing = choice?.guess !== undefined && count > 0 && answer.targets.length >= count;
  const ready = !isWaiting(game, step, answer);
  const self = step.seats[0]!;
  // Somebody who has to guess is safe with themselves.
  const random = () => (choice?.guess ? setTargets(step, [self], 'Choose at random', actingRole(seatById(game, self)!)) : setTargets(step, randomTargets(game, step, secureRng), 'Choose at random'));
  const showsRole = step.role === 'undertaker' || step.role === 'ravenkeeper' || step.role === 'grandmother';
  const decision = ready ? decisionOf(game, step, answer) : null;
  const mayor = ready ? mayorAttacked(game, step, answer) : null;
  const attack = ready && step.role === 'imp' ? attackOf(game, step, answer) : null;
  const { most, least = 0 } = (actOf(step.role) ?? {}) as Act;
  const top = typeof most === 'function' ? most(game) : most;

  return (
    <>
      {choice && count > 0 && answer.targets.length === 0 && !answer.pass && (
        <>
          {/* Whoever names a character only points, and the box below says so. */}
          {(onScreen || !choice.guess) && (
            <p className="picked">
              Tap {count === 3 ? 'the three seats' : count === 2 ? 'both seats' : 'the seat'} they point at{onScreen ? '.' : ', or let them tap on your phone.'}
            </p>
          )}
          {/* Only for somebody who really cannot decide. The choice is the player's, so this must not look like the way to do it. */}
          {!choice.optional && (
            <button type="button" className="aside" onClick={random}>
              <Icon name="dice" /> They cannot decide? <span>{choice.guess ? 'Let them guess themselves' : 'Pick for them'}</span>
            </button>
          )}
        </>
      )}
      {choice?.optional && !answer.pass && answer.targets.length === 0 && !answer.role && (
        <Pill icon="close" onClick={() => passTonight(step)}>
          They shake their head
        </Pill>
      )}
      {choice && !guessing && (answer.targets.length > 0 || answer.pass || (count === 0 && answer.role)) && (
        <div className="line">
          <p className="picked">
            <b>{answer.pass ? 'Nobody tonight' : count === 0 ? roleName(answer.role!) : answer.targets.map(name).join(' + ')}</b>
            {!answer.pass && answer.targets.length < count && <span className="dim"> and…</span>}
          </p>
          <Pill icon="close" onClick={() => setTargets(step, [], 'Clear the choice')}>
            Clear
          </Pill>
        </div>
      )}
      {guessing && (
        <div className="line line--wrap">
          <p className="picked">
            <b>{answer.targets.map(name).join(' + ')}</b> is the…
          </p>
          <span className="line__end">
            <RoleChip role={answer.role} onClick={() => setPicking('guess')} />
            <IconButton icon="close" label="Clear the choice" onClick={() => setTargets(step, [], 'Clear the choice')} />
          </span>
        </div>
      )}
      {choice?.guess && count === 0 && !answer.pass && !answer.role && (
        <div className="line">
          <span className="micro dim">{tapping ? 'Or enter it for them' : 'The character they point at'}</span>
          <RoleChip role={null} onClick={() => setPicking('guess')} />
        </div>
      )}
      {effect && ready && <p className="dim">{effect}</p>}
      {ready && <Outcomes lines={outcomeOf(game, step, answer)} />}
      {mayor && <MayorDeath game={game} answer={answer} {...mayor} onPick={(id) => editAnswer(step, { bounce: id === mayor.mayor ? null : id }, false)} />}
      {attack?.kind === 'passes' && attack.heirs.length > 1 && (
        <NamePills label="Who becomes the Imp" ids={attack.heirs} value={answer.heir} name={name} onPick={(id) => editAnswer(step, { heir: id }, false)} />
      )}
      {decision && (
        <div className="decision">
          <p className="micro dim">{decision.label}, up to you</p>
          <NamePills
            label={decision.label}
            ids={[...(decision.nobody ? [''] : []), ...decision.options]}
            value={answer.pick ?? ''}
            name={(id) => (id === '' ? decision.nobody! : step.role === 'tinker' ? 'They die' : name(id))}
            onPick={(id) => editAnswer(step, { pick: id || null }, false, decision.label)}
          />
        </div>
      )}

      {showsTwo(step) && (
        <>
          <div className="line">
            {answer.none ? (
              <p className="picked">Show that there are no Outsiders</p>
            ) : pair ? (
              <RoleChip role={answer.role} onClick={() => setPicking('role')} />
            ) : (
              <p className="picked">One of these two is the Demon</p>
            )}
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

      {answer.number !== null && top !== undefined && (
        <Segments
          big
          label="Number to show"
          value={answer.number}
          options={range(Math.min(least, answer.number), Math.max(top, answer.number)).map((n) => ({ value: n, label: n }))}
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
      {step.role === 'grandmother' && (
        <p className="picked">
          <b>{answer.targets.map(name).join('') || 'Nobody yet'}</b> <span className="dim">Tap another seat to change.</span>
        </p>
      )}
      {showsRole && ready && <RoleChip role={answer.role} onClick={() => setPicking('role')} />}
      {answer.roles && answer.roles.length > 0 && (
        <div className="chips">
          {answer.roles.map((id, at) => (
            <RoleChip key={id} role={id} {...(step.role === 'dreamer' ? { onClick: () => setPicking({ at }) } : {})} />
          ))}
          {step.role === 'dreamer' && (
            <Pill icon="dice" onClick={() => editAnswer(step, {}, true, 'Pick again')}>
              Another
            </Pill>
          )}
        </div>
      )}

      {reason && (
        <div className="truth" data-false={reason.right ? undefined : ''} role="note">
          {reason.text}{' '}
          <button type="button" onClick={() => editAnswer(step, { truthful: !reason.right }, true)}>
            {reason.right ? 'Mislead them instead' : 'Tell the truth instead'}
          </button>
        </div>
      )}
      {registers.map((which) => {
        const seat = players(game).find((s) => disguiseOf(game, s) === which)!;
        return (
          <Switch
            key={which}
            checked={answer.registers[which]}
            onChange={(on) => editAnswer(step, { registers: { ...answer.registers, [which]: on } }, true)}
          >
            Let {name(seat.id)}, the {roleName(seat.role!)}, pass for {which === 'recluse' ? 'evil' : 'good'}
          </Switch>
        );
      })}

      {picking === 'guess' && (
        <RolePicker
          title={count > 0 ? `${name(self)} thinks ${name(answer.targets[0]!)} is the…` : `${name(self)} chooses the…`}
          value={answer.role}
          options={(id) => canName(choice!, id)}
          onClose={() => setPicking(null)}
          onPick={(role) => {
            pickGuess(step, role);
            setPicking(null);
          }}
        />
      )}
      {/* One of the two has to stay good, and the other one evil. */}
      {picking !== null && typeof picking === 'object' && answer.roles?.[picking.at] && (
        <RolePicker
          title="Show this character"
          value={answer.roles[picking.at]!}
          options={(id) => alignmentOf(id) === alignmentOf(answer.roles![picking.at]!)}
          onClose={() => setPicking(null)}
          onPick={(role) => {
            editAnswer(step, { roles: answer.roles!.map((id, at) => (at === picking.at ? role : id)) }, false);
            setPicking(null);
          }}
        />
      )}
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

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** What comes of a turn, one line for everybody it happens to. */
const Outcomes = ({ lines }: { lines: readonly Outcome[] }) => (
  <>
    {lines.map(({ who, text }) => (
      <p key={`${who}${text}`}>
        {who && <b>{who}</b>} {text}
      </p>
    ))}
  </>
);

/** The Demon sleeps tonight, but last night's poison does not. */
function stoppedOutcome(game: Game, step: Step): Outcome[] {
  const seat = seatById(game, step.seats[0]);
  return seat?.role === 'pukka' ? pukkaOutcome(game, seat, weaknessOf(game, seat)) : [{ text: 'They learn who the Exorcist is, and attack nobody tonight.' }];
}

/** What the Lunatic is told. The storyteller has picked it before the game, or the app has. */
function Fooled({ game }: { game: Game }) {
  const told = game.delusion;
  if (!told) return null;
  return (
    <>
      <p>
        They think that <b>{namesOf(game, told.minions)}</b> {told.minions.length === 1 ? 'is their Minion' : 'are their Minions'}, and that nobody has these three. <span className="dim">None of it has to be true.</span>
      </p>
      <div className="chips">
        {told.bluffs.map((id) => (
          <RoleChip key={id} role={id} />
        ))}
      </div>
    </>
  );
}

/** Whom the Lunatic has just attacked, in vain. */
function Chosen({ game, step }: { game: Game; step: Step }) {
  const { targets = [] } = game.night.answers[`lunatic:${step.key.slice('report:'.length)}`] ?? {};
  return (
    <p>
      The Lunatic chose <b>{targets.length > 0 ? namesOf(game, targets) : 'nobody'}</b>. <span className="dim">The Demon may attack the same players, so that the Lunatic goes on believing it.</span>
    </p>
  );
}

/** The Mayor was attacked. The storyteller may let somebody else die for them. */
function MayorDeath({ game, answer, mayor, candidates, onPick }: { game: Game; answer: Answer; mayor: string; candidates: string[]; onPick: (id: string) => void }) {
  const dies = answer.bounce ?? mayor;
  const name = (id: string) => seatName(game, id);
  const victim = seatById(game, dies);
  // Two who are woken because they have died, or a Philosopher who has chosen one of them.
  const woken = victim && ([actingRole(victim), chosenBy(victim)] as const).find((id) => id === 'ravenkeeper' || id === 'sage');
  const attacked = seatById(game, mayor);
  return (
    <>
      <p>
        {attacked && isThe(game, attacked, 'mayor')}. <b>{answer.bounce ? `${name(dies)} dies instead.` : `${name(dies)} dies.`}</b> <span className="dim">Tap a name to change who dies.</span>
        {woken && (
          <span className="dim">
            {' '}
            {name(dies)} {actingRole(victim!) === woken ? 'is' : 'has the ability of'} the {roleName(woken)}, and is woken for it.
          </span>
        )}
      </p>
      <NamePills label="Who dies" ids={[mayor, ...candidates]} value={dies} name={name} onPick={onPick} />
    </>
  );
}
