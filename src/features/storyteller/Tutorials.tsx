import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { setSettings, useGame, usePreset, useSettings } from '../../app/store';
import { BASICS, SLIDES_VERSION, deckTitle, pictureSlides, wakesUp, type DeckId, type WakeScene } from '../../game/lessons';
import { TEAMS, roleName, teamOf, teamTitle } from '../../game/roles';
import { players, seatName } from '../../game/seating';
import { MAX_PLAYERS, MIN_PLAYERS, isTableSize } from '../../game/setup';
import type { RoleId } from '../../game/types';
import { IconButton, Pill, Segments } from '../../ui/Controls';
import { Icon, RoleIcon, type IconName } from '../../ui/Icon';
import { LessonSlide } from '../lesson/LessonSlide';
import {
  goToSlide,
  isWaitingFor,
  lessonStore,
  nextSlide,
  onceMore,
  pickAtRandom,
  placeStore,
  previousSlide,
  shakeHead,
  showAnother,
  showNumber,
  showYes,
  slidesFor,
  startLesson,
  stopLesson,
  tapCharacter,
  tapPerson,
  tutorialsStore,
  type Teaching,
} from './lesson';
import { PageTitle } from './PageTitle';
import { enterPractice } from './practice';
import { linkStore } from './session';
import { WakeView } from './WakeView';

/** Everything the storyteller needs to explain the game: a list to choose from, and the remote for whatever is being shown. */
export function Tutorials() {
  const open = tutorialsStore.use((o) => o);
  const lesson = lessonStore.use((l) => l);
  if (!open) return null;
  return createPortal(lesson ? <Presenter lesson={lesson} /> : <Choose />, document.body);
}

export const openTutorials = (): void => tutorialsStore.set(true);

/** Straight to the storyteller's own tutorial. */
export function openHosting(): void {
  setSettings({ toured: true });
  startLesson('host');
  tutorialsStore.set(true);
}

/** Out of the slides and into the real thing, with invented players. */
function tryIt(): void {
  stopLesson();
  closeTutorials();
  enterPractice();
}

function closeTutorials(): void {
  tutorialsStore.set(false);
  // Next time everybody can see it again.
  placeStore.set('screen');
}

/** Which of the two pages has been open since before the slides were changed. Everybody would see others than the ones on this phone. */
const useOlder = (): 'screen' | 'phone' | null =>
  linkStore.use(({ status, info }) => {
    if (status !== 'linked' || !info) return null;
    const theirs = info.slides ?? 0;
    return theirs < SLIDES_VERSION ? 'screen' : theirs > SLIDES_VERSION ? 'phone' : null;
  });

/** A screen that has been there before counts as there. It comes back by itself. */
const useHasScreen = (): boolean => linkStore.use(({ status, info }) => info !== null && (status === 'linked' || status === 'retrying' || status === 'offline'));

// The list --------------------------------------------------------------------------------------

function Choose() {
  const enabled = useSettings((s) => s.enabled);
  const { name: preset, roles } = usePreset();
  const place = placeStore.use((p) => p);
  const screen = useHasScreen();
  const older = useOlder();
  const count = useGame((g) => players(g).length);
  useEscape(closeTutorials);
  const hidden = roles.some((id) => !enabled.includes(id));

  return (
    <div className="overlay tutorials" data-theme="night" role="dialog" aria-modal="true" aria-label="Tutorials">
      <div className="page grain">
        <PageTitle lines={['Learn', 'and teach']} note="Tutorials" quiet>
          <IconButton icon="close" label="Close" onClick={closeTutorials} />
        </PageTitle>
        <h2 className="micro dim">For you, on this phone only</h2>
        <div className="decks">
          <Deck deck="host" icon="bell" note="You have played before, and now you run the game" onOpen={openHosting} />
          <button type="button" className="deck" onClick={tryIt}>
            <Icon name="ring" line={3.6} />
            <span>
              <span className="caps">Practice game</span>
              <small>The real app with eight invented players</small>
              <span className="micro">As long as you like</span>
            </span>
            <Icon name="arrow" />
          </button>
        </div>
        <h2 className="micro dim tutorials__table">For everybody at the table{screen && (place === 'screen' ? ', on the public screen' : ', on this phone')}</h2>
        {screen && (
          <Segments
            label="Where tutorials are shown"
            value={place}
            options={[
              { value: 'screen', label: <><Icon name="screen" /> Public screen</> },
              { value: 'phone', label: <><Icon name="phone" /> This phone</> },
            ]}
            onChange={(value) => placeStore.set(value)}
          />
        )}
        {place === 'screen' && older && (
          <p className="issues">{older === 'screen' ? 'The page on the screen has older slides than this phone. Reload it there first.' : 'This page has older slides than the screen. Reload it first.'}</p>
        )}
        <div className="decks">
          <Deck deck="genre" icon="wolf" note="What games like this are about" />
          <Deck deck="intro" icon="tower" note="What is different here, and how each side wins" />
          <Deck deck="types" icon="token" note="Townsfolk, Outsiders, Minions and Demons" />
          <Deck deck="game" icon="moon" note="Night and day, step by step" />
          <Deck deck="numbers" icon="numbers" note={`Character types for ${MIN_PLAYERS} to ${MAX_PLAYERS} players${isTableSize(count) ? `. Your ${count} are marked` : ''}`} />
        </div>
        {TEAMS.map((team) => ({ team, cast: roles.filter((id) => teamOf(id) === team) })).map(
          ({ team, cast }) =>
            cast.length > 0 && (
              <section key={team} className="cast" data-team={team}>
                <h2 className="micro dim">{teamTitle(team, cast.length)}</h2>
                <ul>
                  {cast.map((id) => (
                    <li key={id}>
                      <button type="button" data-off={enabled.includes(id) ? undefined : ''} onClick={() => startLesson(id)}>
                        <RoleIcon role={id} line={4.2} />
                        <span className="caps">{roleName(id)}</span>
                        {wakesUp(id) && <Icon name="moon" line={7} label="With a practice night" />}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ),
        )}
        <p className="fine dim">
          A moon means that you wake this character at night. Their tutorial goes through it: the screen shows what they will see, and you tap who they point at.
          {hidden && ' Faded characters are switched off in the players’ guide.'}
        </p>
        <p className="fine dim">These are the characters of “{preset}”. For others, choose another preset on the Characters page.</p>
      </div>
    </div>
  );
}

function Deck({ deck, icon, note, onOpen = () => startLesson(deck) }: { deck: DeckId; icon: IconName; note: string; onOpen?: () => void }) {
  const count = useMemo(() => pictureSlides(deck, []).length, [deck]);
  return (
    <button type="button" className="deck" onClick={onOpen}>
      <Icon name={icon} line={3.6} />
      <span>
        <span className="caps">{deckTitle(deck)}</span>
        <small>{note}</small>
        <span className="micro">{count === 1 ? '1 slide' : `${count} slides`}</span>
      </span>
      <Icon name="arrow" />
    </button>
  );
}

// The remote ------------------------------------------------------------------------------------

function Presenter({ lesson }: { lesson: Teaching }) {
  const { deck, picks } = lesson;
  const screen = useHasScreen();
  const answering = linkStore.use((l) => l.status === 'linked');
  const older = useOlder();
  const turn = useSettings((s) => s.turn);
  const { roles } = usePreset();
  const count = useGame((g) => players(g).length);
  // With a screen this phone is the remote. Without one, the slides are on this phone, and so are the players' eyes.
  const own = deck === 'host';
  const remote = placeStore.use((p) => p) === 'screen' && screen && !own;
  const [notes, setNotes] = useState(false);
  const slides = slidesFor(lesson);
  const at = Math.min(lesson.at, slides.length - 1);
  const slide = slides[at]!;
  const { scene, pick } = slide;
  const wake = scene.kind === 'wake' ? scene : null;
  const last = at >= slides.length - 1;
  const waiting = isWaitingFor(slide, lesson);
  const following = useFollowing(deck);
  // Beside a name there is nothing to tap by accident.
  const taps = !remote && !pick && !(wake && !wake.card);
  // The storyteller's own tutorial ends in a practice game.
  const next = own && last ? tryIt : nextSlide;
  const swipe = useSwipe(own && last ? () => {} : nextSlide, previousSlide, taps);

  useEscape(stopLesson);
  useClicker();

  return (
    <div className="overlay teach" data-theme="night" data-remote={remote ? '' : undefined} role="dialog" aria-modal="true" aria-label={`${deckTitle(deck)}, slide ${at + 1} of ${slides.length}`}>
      <header className="teach__top">
        <p className="micro">
          {remote && <Icon name="screen" label="On the public screen" />}
          <b>{deckTitle(deck)}</b>
          <span className="dim">
            {at + 1} / {slides.length}
          </span>
        </p>
        <IconButton icon="close" label="End this tutorial" onClick={stopLesson} />
      </header>
      <nav className="teach__bar" aria-label="Slides">
        {slides.map((s, i) => (
          <button key={i} type="button" data-done={i <= at ? '' : undefined} aria-current={i === at ? 'step' : undefined} aria-label={`Slide ${i + 1}: ${s.title}`} onClick={() => goToSlide(i)} />
        ))}
      </nav>

      <div className="teach__slide" {...swipe}>
        {wake ? <WakeView key={at} scene={wake} turn={turn} over={last} onTap={tapPerson} onGuess={tapCharacter} mirror={remote} /> : <LessonSlide slide={slide} id={`${deck}/${at}/${picks.join()}`} roles={roles} players={count} onPick={tapPerson} />}
      </div>

      <div className="teach__side">
        {remote && (!answering || older) && (
          <p className="issues teach__lost">
            {!answering ? 'The screen is not answering.' : older === 'screen' ? 'The page on the screen has older slides. Reload it there.' : 'This page has older slides than the screen. Reload it.'}
            <button type="button" className="pill micro" onClick={() => placeStore.set('phone')}>
              Show it here
            </button>
          </p>
        )}
        {(remote || notes || own) && (
          <div className="teach__notes">
            {!own && <p className="micro dim">You could say</p>}
            <p>{slide.say}</p>
          </div>
        )}
        {wake?.tune && <Tune tune={wake.tune} />}
        {wake && !wake.card && !last && <Actor scene={wake} />}
        {pick && !wake && <p className="teach__hint caps">{picks.length > 0 ? <Chosen /> : pick.hint}</p>}
        <div className="teach__more">
          {!remote && !own && (
            <Pill icon="note" active={notes} onClick={() => setNotes(!notes)}>
              Notes
            </Pill>
          )}
          {/* One line whatever happens, so that the seats stay put while somebody is tapping them. */}
          {wake && pick && waiting > 0 && (
            <Pill icon="dice" onClick={pickAtRandom}>
              Pick at random
            </Pill>
          )}
          {wake && pick?.optional && waiting > 0 && (
            <Pill icon="close" onClick={shakeHead}>
              Not tonight
            </Pill>
          )}
          {wake && pick && waiting === 0 && (
            <p className="teach__hint caps">
              {lesson.pass ? (
                <>
                  Not tonight. <em>Tap to change</em>
                </>
              ) : (
                <Chosen />
              )}
            </p>
          )}
          {last && slides.some((s) => s.pick || s.scene.kind === 'wake') && (
            <Pill icon="undo" onClick={onceMore}>
              Once more
            </Pill>
          )}
          {last && following && (
            <Pill icon="arrow" onClick={() => startLesson(following)}>
              {deckTitle(following)}
            </Pill>
          )}
        </div>
        <footer className="teach__foot">
          <button type="button" className="teach__back" aria-label="Previous slide" disabled={at === 0} onClick={previousSlide}>
            <Icon name="arrow-left" />
          </button>
          {waiting > 0 ? (
            <p className="teach__next teach__next--wait caps" role="status">
              <span>{pick!.roles ? (remote ? pick!.hint : 'Tap a character') : picks.length > 0 ? (waiting > 1 ? 'And two more' : 'And one more') : remote ? pick!.hint : pick!.count > 1 ? `Tap ${pick!.count === 2 ? 'two' : 'three'} names` : 'Tap a name'}</span>
              <Icon name="point" />
            </p>
          ) : (
            <button type="button" className="teach__next caps" onClick={next}>
              <span>{wake && pick && !remote && !lesson.pass ? `Choose ${pick.roles ? roleName(lesson.guess!) : picks.map((id) => seatName(wake.game, id)).join(' + ')}` : (slide.next ?? (last ? 'Done' : 'Next'))}</span>
              <Icon name={own && last ? 'ring' : last ? 'check' : wake ? iconFor(slide.next) : 'arrow'} />
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

const Chosen = () => (
  <>
    Chosen. <em>Tap to change</em>
  </>
);

const iconFor = (next: string | undefined): IconName => (next?.startsWith('Wake') ? 'eye' : next === 'Back to sleep' ? 'eye-closed' : 'arrow');

/** Anybody at the table can play the character. */
const Actor = ({ scene: { game, actor, role } }: { scene: WakeScene }) => (
  <p className="teach__hint caps">
    {seatName(game, actor)} plays the {roleName(role)}. <em>Tap a name to change</em>
  </p>
);

/** The storyteller decides what is shown, exactly as in a real night. */
function Tune({ tune }: { tune: NonNullable<WakeScene['tune']> }): ReactNode {
  if (tune.kind === 'other')
    return (
      <div className="teach__more">
        <Pill icon="dice" onClick={showAnother}>
          Another
        </Pill>
      </div>
    );
  if (tune.kind === 'yes')
    return (
      <Segments
        big
        label="Answer to show"
        value={tune.yes ? 'yes' : 'no'}
        options={[
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
        ]}
        onChange={(value) => showYes(value === 'yes')}
      />
    );
  return <Segments big label="Number to show" value={tune.n} options={Array.from({ length: tune.max - tune.min + 1 }, (_, i) => ({ value: tune.min + i, label: tune.min + i }))} onChange={showNumber} />;
}

/** What usually comes after this one. Characters follow each other in the order of the list, without those switched off. */
function useFollowing(deck: DeckId): DeckId | null {
  const enabled = useSettings((s) => s.enabled);
  const { roles } = usePreset();
  const basic = BASICS.findIndex((id) => id === deck);
  // After how to play comes the game. The numbers are for looking something up.
  if (deck === 'game' || deck === 'host') return null;
  if (basic >= 0) return BASICS[basic + 1] ?? null;
  return roles.slice(roles.indexOf(deck as RoleId) + 1).find((id) => enabled.includes(id)) ?? null;
}

function useEscape(run: () => void): void {
  const callback = useRef(run);
  callback.current = run;
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key === 'Escape') callback.current();
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);
}

/** Arrow keys on a laptop, and the page keys that presentation clickers send. */
function useClicker(): void {
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') nextSlide();
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') previousSlide();
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);
}

/** Swiping turns the slides. With the slides on this phone, a tap does too: on the left goes back, anywhere else goes on. */
function useSwipe(next: () => void, previous: () => void, taps: boolean) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      from.current = { x: e.clientX, y: e.clientY };
      swiped.current = false;
    },
    onPointerUp: (e: React.PointerEvent) => {
      const start = from.current;
      from.current = null;
      if (!start) return;
      const dx = e.clientX - start.x;
      if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(e.clientY - start.y) * 1.4) return;
      swiped.current = true;
      if (dx < 0) next();
      else previous();
    },
    onPointerCancel: () => {
      from.current = null;
    },
    // Decided before anybody at the table notices the tap: the end of a swipe is not one.
    onClickCapture: (e: React.MouseEvent) => {
      if (!swiped.current) return;
      swiped.current = false;
      e.stopPropagation();
      e.preventDefault();
    },
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      if (!taps || (e.target as Element).closest('button')) return;
      const box = e.currentTarget.getBoundingClientRect();
      if (e.clientX < box.left + box.width * 0.3) previous();
      else next();
    },
  };
}
