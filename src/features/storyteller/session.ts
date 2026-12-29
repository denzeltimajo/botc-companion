import { act, asideStore, createStore, enabledRoles, gameStore, guideConfig, realGame, setSettings, settingsStore, showingStore, useSettings, type MusicLink, type Settings, type Showing } from '../../app/store';
import type { ShowCard } from '../../game/cards';
import { TOKEN_LABEL } from '../../game/effects';
import { guideUrl } from '../../game/guideLink';
import { currentStep, finishStep } from '../../game/game';
import { blankAnswer, cardsFor, fillAnswer, isNaming, namesCharacter, nightSteps, type Step } from '../../game/night';
import { toPracticeState, toPublicState } from '../../game/publicState';
import { secureRng } from '../../game/random';
import { seatName } from '../../game/seating';
import { roleName } from '../../game/roles';
import type { Answer, Game, RoleId, TokenKind } from '../../game/types';
import { tidyTitle } from '../../game/youtube';
import type { ScreenInfo } from '../../net/protocol';
import { ScreenLink, type LinkSnapshot } from '../../net/screenLink';
import { lessonStore, placeStore, tutorialOnScreen } from './lesson';
import { openTableUrl, tableStore } from './table';

export type Tab = 'players' | 'characters' | 'grimoire' | 'guide' | 'screen';

/** Storyteller view state. Never saved: a reload always opens with everything covered. */
export const tabStore = createStore<Tab>(gameStore.get().game.stage === 'setup' ? 'players' : 'grimoire');

/** Whether characters are visible on this phone. */
export const openStore = createStore(false);

/** The list of who wakes tonight is open. */
export const tonightStore = createStore(false);

/**
 * When the game on this phone has ended, or has come back after it had ended, by `performance.now()`. For a moment nothing may
 * put it away then, because the button for that is right where the last tap was.
 */
export const endedStore = createStore(-Infinity);

let shown = gameStore.get().game;
gameStore.subscribe(() => {
  const { game } = gameStore.get();
  if (game.stage === 'over' && (shown.stage !== 'over' || shown.id !== game.id)) endedStore.set(performance.now());
  shown = game;
});

// The players' guide ----------------------------------------------------------------------------

const currentGuideUrl = (): string => guideUrl(guideConfig(), location);

// The public screen -----------------------------------------------------------------------------

export const linkStore = createStore<LinkSnapshot>({ status: 'idle', code: '', info: null });

let link: ScreenLink | null = null;
export const screenLink = (): ScreenLink =>
  (link ??= new ScreenLink((snapshot) => {
    linkStore.set(snapshot);
    if (snapshot.info) learnNames(snapshot.info);
    // The next screen shows another code, so there is nothing left to look for.
    if (snapshot.status === 'closed') setSettings({ screenCode: '' });
  }));

/** YouTube tells the screen what a video is called, and the screen tells this phone. */
function learnNames(info: ScreenInfo): void {
  const { links } = settingsStore.get();
  const nameOf = (link: MusicLink) => tidyTitle(info.videos?.find((v) => v.id === link.id)?.title ?? '') || link.name;
  if (links.some((l) => nameOf(l) !== l.name)) setSettings({ links: links.map((l) => ({ ...l, name: nameOf(l) })) });
}

/** Everything the screen can play, or null while that is not known. A video that only waits for a tap counts, because it will. */
export function playableOn(info: ScreenInfo | null): string[] | null {
  if (!info) return null;
  const { videos } = info;
  const links = videos ? settingsStore.get().links.filter((l) => !videos.some((v) => v.id === l.id && v.problem !== null && v.problem !== 'tap')) : [];
  return [...info.tracks, ...links].map(({ id }) => id);
}

/** Sends the public picture whenever anything in it could have changed. Returns a function that stops. */
export function startBroadcast(): () => void {
  let queued = false;
  const push = () => {
    queued = false;
    const { tips } = settingsStore.get();
    // While the storyteller practices, the screen stays with the real table.
    const controls = asideStore.get()?.controls ?? settingsStore.get().controls;
    const card = cardOnScreen();
    const { lesson, night } = tutorialOnScreen();
    const extras = {
      guide: currentGuideUrl(),
      tips,
      tracks: playableOn(linkStore.get().info),
      now: Date.now(),
      tokenLabel: (kind: string) => TOKEN_LABEL[kind as TokenKind],
    };
    // Nothing is ever put in front of a card for a player who has really been woken.
    screenLink().push(
      night && !card
        ? toPracticeState(night.game, night.card, controls, extras)
        : toPublicState(realGame(), controls, { ...extras, card, joinUrl: openTableUrl(), lesson }),
    );
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(push);
  };
  queue();
  const stops = [gameStore, asideStore, settingsStore, showingStore, tableStore, linkStore, lessonStore, placeStore].map((store) => store.subscribe(queue));
  return () => stops.forEach((stop) => stop());
}

const screenLinked = (): boolean => linkStore.get().status === 'linked' && asideStore.get() === null;

/** There is a public screen that shows this game. A practice game never goes there. */
export const useScreenLinked = (): boolean => {
  const practicing = asideStore.use((aside) => aside !== null);
  return linkStore.use((l) => l.status === 'linked') && !practicing;
};

// Cards for players -----------------------------------------------------------------------------

type Place = Settings['showOn'];

/**
 * What somebody is asked for: players, and a few of them for a character after that. The list of characters has a place of its
 * own, because it is easier to tap than to point at. Everything else is where all cards are.
 */
type Question = 'players' | 'character';
const placeOf = (question: Question, { showOn, pickOn }: Pick<Settings, 'showOn' | 'pickOn'>): Place => (question === 'character' ? pickOn : showOn);
const questionNow = (game: Game, step: Step): Question => (isNaming(game, step) ? 'character' : 'players');

/** Whether a question goes to the public screen right now. All other cards go where players are chosen. */
const usesScreen = (question: Question = 'players'): boolean => placeOf(question, settingsStore.get()) === 'screen' && screenLinked() && gameStore.get().game.stage === 'night';

/** What this turn asks for now, and where. */
export function useQuestion(game: Game, step: Step) {
  const linked = useScreenLinked();
  const showOn = useSettings((s) => s.showOn);
  const pickOn = useSettings((s) => s.pickOn);
  const question = questionNow(game, step);
  const place = placeOf(question, { showOn, pickOn });
  return {
    question,
    place,
    onScreen: linked && place === 'screen',
    /** The character is chosen on this phone, now or after they have pointed at a player. */
    tapping: namesCharacter(step) && !(linked && pickOn === 'screen'),
  };
}

/** The switch at the top of a turn. While a character is asked for, it is only about the list of characters. */
export function placeCards(question: Question, place: Place): void {
  stopShowing();
  setSettings({ ...(question === 'character' ? { pickOn: place } : { showOn: place }), asked: true });
}

type Part = NonNullable<Showing['part']>;

/** The player has to point at somebody, or at a character. */
export const isQuestion = (card: ShowCard): boolean => card.kind === 'choose' || card.kind === 'guess';

const isAnswered = (card: ShowCard): boolean =>
  card.kind === 'choose' ? card.pass === true || (card.picked?.length ?? 0) >= card.count : card.kind === 'guess' ? card.pass === true || card.picked != null : true;

/** The cards of one part of a night step, worked out from the game as it is now. */
function stepCards(step: Step, part: Part): ShowCard[] {
  const { game } = gameStore.get();
  const answer = game.night.answers[step.key];
  const passed = answer?.pass ? { pass: true as const } : {};
  const who = answer?.targets[0];
  return cardsFor(game, step, answer, enabledRoles())
    .filter((card) => isQuestion(card) === (part === 'question'))
    .map((card) =>
      card.kind === 'choose' ? { ...card, picked: [...(answer?.targets ?? [])], ...passed } : card.kind === 'guess' ? { ...card, picked: answer?.role ?? null, ...(who ? { who } : {}), ...passed } : card,
    );
}

/**
 * What there is to ask in one of the two places. A character is only asked for once it is clear which player it is about, and
 * that player is never chosen on the phone: whoever has to name a character points at them.
 */
function questionsOn(place: Place, step: Step): ShowCard[] {
  const { game } = gameStore.get();
  return stepCards(step, 'question').filter((card) =>
    card.kind === 'guess' ? isNaming(game, step) && usesScreen('character') === (place === 'screen') : usesScreen() === (place === 'screen') && (place === 'screen' || !namesCharacter(step)),
  );
}

/**
 * What the public screen shows a woken player. A question follows the game, so a seat tapped in the grimoire is marked
 * there at once. An answer stays exactly as it was shown: following along while the storyteller changes a pair of
 * players would leave one of them on screen alone, and give them away.
 */
export function cardOnScreen(): ShowCard | null {
  const showing = showingStore.get();
  if (showing?.on !== 'screen') return null;
  const { game } = gameStore.get();
  if (showing.part === 'question' && game.stage === 'night') {
    const step = currentStep(game);
    if (step.key !== showing.step) return null;
    // The next question is up as soon as the one before it has been answered.
    const questions = questionsOn('screen', step);
    return questions.find((card) => !isAnswered(card)) ?? questions[questions.length - 1] ?? null;
  }
  return showing.cards[showing.index] ?? null;
}

let showings = 0;

/** Shows cards to a woken player, on the public screen if the storyteller prefers that and one is connected. */
export function showCards(cards: ShowCard[], { step, part, on, viewer }: { step?: Step; part?: Part; on?: Place; viewer?: string } = {}): void {
  if (cards.length === 0) return;
  showingStore.set({
    id: ++showings,
    cards,
    index: 0,
    on: on ?? (usesScreen() ? 'screen' : 'phone'),
    step: step?.key ?? null,
    part: part ?? null,
    viewer: viewer ?? step?.seats[0] ?? null,
  });
}

/** Tells a woken player what they learn. */
export const showAnswer = (step: Step): void => showCards(stepCards(step, 'answer'), { step, part: 'answer' });

/** Asks a woken player for what is asked now, wherever that is done. */
export function ask(step: Step): void {
  const on = usesScreen(questionNow(gameStore.get().game, step)) ? 'screen' : 'phone';
  showCards(questionsOn(on, step), { step, part: 'question', on });
}

/** The card on the public screen follows the game from here on. It goes if there is nothing left to ask there. */
function askOnScreen(step: Step): void {
  const cards = questionsOn('screen', step);
  if (cards.length > 0) showCards(cards, { step, part: 'question', on: 'screen' });
  else stopShowing();
}

export const stopShowing = (): void => showingStore.set(null);

/** Shuts the card on this phone. Someone who has just seen their character is done, so the next player is up at once. */
export function closeCard(): void {
  const showing = showingStore.get();
  stopShowing();
  const { game } = gameStore.get();
  if (!showing?.step || game.stage !== 'night') return;
  const step = currentStep(game);
  if (step.type === 'character' && step.key === showing.step && !game.night.done.includes(step.key))
    act(`Show ${seatName(game, step.seats[0])} their character`, (g) => finishStep(g, enabledRoles(), secureRng));
}

// Night answers ---------------------------------------------------------------------------------

/** Changes the answer for a step. `refill` works out whatever follows from the change. */
export function editAnswer(step: Step, patch: Partial<Answer>, refill: boolean, label = 'Change answer'): void {
  act(label, (game) => {
    const next = { ...(game.night.answers[step.key] ?? blankAnswer()), ...patch };
    game.night.answers[step.key] = next;
    if (!refill) return;
    // Whoever chooses the Goon is drunk from that moment on, and no longer learns the truth.
    const now = nightSteps(game).find((s) => s.key === step.key) ?? step;
    if (now.impaired !== step.impaired) next.truthful = !now.impaired;
    game.night.answers[step.key] = fillAnswer(game, now, next, enabledRoles(), secureRng);
  });
}

/**
 * Records who a woken player chose, tapped in the grimoire. With cards on the public screen the question opens there and
 * marks every seat as it is tapped, so the player can see that the storyteller got the right people before the result.
 */
export function pickTargets(step: Step, targets: string[]): void {
  const { game } = gameStore.get();
  editAnswer(step, { targets, pass: false }, true, targets.length > 0 ? `Choose ${targets.map((id) => seatName(game, id)).join(' and ')}` : 'Clear the choice');
  if (usesScreen()) askOnScreen(step);
}

/** The same for a character they point at. */
export function pickGuess(step: Step, role: RoleId): void {
  editAnswer(step, { role, pass: false }, true, `Choose the ${roleName(role)}`);
  if (usesScreen('character')) askOnScreen(step);
}

/** They shake their head: nobody tonight. */
export function passTonight(step: Step): void {
  editAnswer(step, { targets: [], role: null, pass: true }, true, 'Nobody tonight');
  if (usesScreen(questionNow(gameStore.get().game, step))) askOnScreen(step);
}

/** A choice nobody made: drawn at random, or cleared again. Only touches the public screen if this player is already looking at it. */
export function setTargets(step: Step, targets: string[], label: string, role: RoleId | null = null): void {
  editAnswer(step, { targets, role, pass: false }, true, label);
  if (showingStore.get()?.on === 'screen' && showingStore.get()?.step === step.key) askOnScreen(step);
}
