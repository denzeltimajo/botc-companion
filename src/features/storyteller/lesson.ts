import { createStore, currentPreset, gameStore, settingsStore } from '../../app/store';
import type { ShowCard } from '../../game/cards';
import { BASICS, canPlay, isDeck, slidesOf, type Chair, type DeckId, type Lesson, type Play, type Slide } from '../../game/lessons';
import { sample, secureRng } from '../../game/random';
import type { Game, RoleId, Seat } from '../../game/types';

const KEY = 'belfry.lesson';

type Place = 'screen' | 'phone';

/** A tutorial as the storyteller's phone knows it. The public screen gets to know much less. */
export interface Teaching extends Play {
  deck: DeckId;
  at: number;
}

const clean = (deck: DeckId): Teaching => ({ deck, at: 0, picks: [], seed: 1 + Math.floor(secureRng() * 1e6), actor: null, round: 0, yes: null, number: null, guess: null, pass: false });

/**
 * Survives a reload, so that a phone that dozes off in the middle of a tutorial does not end it for everybody. Where it was
 * shown is part of that: a tutorial for one player's eyes must not turn up on the public screen afterwards.
 */
function load(): { lesson: Teaching; place: Place } | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as (Partial<Teaching> & { place?: Place }) | null;
    if (!saved || !isDeck(saved.deck)) return null;
    const { place, ...rest } = saved;
    const lesson = { ...clean(saved.deck), ...rest };
    const sound = Number.isInteger(lesson.at) && lesson.at >= 0 && Array.isArray(lesson.picks) && Number.isInteger(lesson.seed) && Number.isInteger(lesson.round);
    return sound ? { lesson, place: place === 'phone' ? 'phone' : 'screen' } : null;
  } catch {
    return null;
  }
}
const before = load();

/** The tutorial being presented. It goes to the public screen if there is one, and otherwise fills this phone. */
export const lessonStore = createStore<Teaching | null>(before?.lesson ?? null);

/** The list of tutorials is open. */
export const tutorialsStore = createStore(lessonStore.get() !== null);

/** Slides go to the public screen whenever there is one. Kept on the phone, they are for somebody with a question of their own. */
export const placeStore = createStore<Place>(before?.place ?? 'screen');
placeStore.subscribe(() => save(lessonStore.get()));

function set(lesson: Teaching | null): void {
  lessonStore.set(lesson);
  save(lesson);
}
const change = (patch: Partial<Teaching>): void => {
  const lesson = lessonStore.get();
  if (lesson) set({ ...lesson, ...patch });
};

function save(lesson: Teaching | null): void {
  try {
    if (lesson) sessionStorage.setItem(KEY, JSON.stringify({ ...lesson, place: placeStore.get() }));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Private browsing: it lasts until the page is closed.
  }
}

// The slides ------------------------------------------------------------------------------------

/** Who sits where. The only thing a practice night is told about the real table. */
const chairsOf = (seats: readonly Seat[]): Chair[] => seats.map(({ id, name, kind }) => ({ id, name, empty: kind === 'empty' }));

let latest: { lesson: Teaching; seats: readonly Seat[]; pointing: boolean; listed: readonly RoleId[]; slides: Slide[] } | null = null;

/** All slides of a tutorial. Remembered until something changes, so that the phone and the public screen get the same night. */
export function slidesFor(lesson: Teaching): Slide[] {
  const { seats } = gameStore.get().game;
  const { pickOn, enabled: listed } = settingsStore.get();
  // A rehearsal has to be like the real night at this table.
  const pointing = pickOn === 'screen';
  if (latest?.lesson !== lesson || latest.seats !== seats || latest.pointing !== pointing || latest.listed !== listed)
    latest = { lesson, seats, pointing, listed, slides: slidesOf(lesson.deck, { ...lesson, pointing, listed }, chairsOf(seats)) };
  return latest.slides;
}

export const slideNow = (lesson: Teaching): Slide => {
  const slides = slidesFor(lesson);
  return slides[Math.min(lesson.at, slides.length - 1)]!;
};

/** What a tutorial puts on the public screen: a slide, or a night that is being practiced. */
export function tutorialOnScreen(): { lesson: Lesson | null; night: { game: Game; card: ShowCard | null } | null } {
  const lesson = placeStore.get() === 'screen' ? lessonStore.get() : null;
  // The one for the storyteller is nobody else's business.
  if (!lesson || lesson.deck === 'host') return { lesson: null, night: null };
  const { scene } = slideNow(lesson);
  if (scene.kind === 'wake') return { lesson: null, night: { game: scene.game, card: scene.card } };
  const general = BASICS.some((id) => id === lesson.deck);
  return { lesson: { deck: lesson.deck, at: lesson.at, picks: [...lesson.picks], ...(general ? { roles: currentPreset().roles } : {}) }, night: null };
}

// The remote ------------------------------------------------------------------------------------

export const startLesson = (deck: DeckId): void => set(clean(deck));
export const stopLesson = (): void => set(null);

export function goToSlide(at: number): void {
  const lesson = lessonStore.get();
  if (lesson) change({ at: Math.max(0, Math.min(at, slidesFor(lesson).length - 1)) });
}

export const previousSlide = (): void => goToSlide((lessonStore.get()?.at ?? 0) - 1);

/** How many taps are missing before the night can go on, because somebody still has to point at somebody or something. */
export function isWaitingFor({ scene, pick }: Slide, { picks, guess, pass }: Pick<Teaching, 'picks' | 'guess' | 'pass'>): number {
  if (scene.kind !== 'wake' || !pick || (pick.optional && pass)) return 0;
  return pick.roles ? (guess ? 0 : 1) : Math.max(0, pick.count - picks.length);
}

/** On to the next slide, and out after the last. A question waits until it has been answered. */
export function nextSlide(): void {
  const lesson = lessonStore.get();
  if (!lesson || isWaitingFor(slideNow(lesson), lesson) > 0) return;
  if (lesson.at >= slidesFor(lesson).length - 1) stopLesson();
  else goToSlide(lesson.at + 1);
}

/** Somebody points at this player, or changes their mind. While everybody is asleep, it is who plays the character. */
export function tapPerson(id: string): void {
  const lesson = lessonStore.get();
  if (!lesson) return;
  const { pick, scene } = slideNow(lesson);
  if (scene.kind === 'wake' && !scene.card) {
    if (canPlay(scene.game, id) && id !== scene.actor) change({ actor: id, picks: [], yes: null, number: null, guess: null, pass: false });
    return;
  }
  if (!pick || pick.roles || pick.blocked.includes(id)) return;
  // Another choice has another answer.
  change({ picks: lesson.picks.includes(id) ? lesson.picks.filter((p) => p !== id) : [...lesson.picks, id].slice(-pick.count), yes: null, number: null, pass: false });
}

/** Somebody points at a character. */
export const tapCharacter = (role: RoleId): void => change({ guess: lessonStore.get()?.guess === role ? null : role, pass: false });

/** Or shakes their head. */
export const shakeHead = (): void => change({ picks: [], guess: null, pass: true });

/** For a storyteller who practices alone. */
export function pickAtRandom(): void {
  const lesson = lessonStore.get();
  const slide = lesson && slideNow(lesson);
  if (slide?.scene.kind !== 'wake' || !slide.pick) return;
  const { game } = slide.scene;
  const { blocked, count, roles } = slide.pick;
  if (roles) return change({ guess: sample(roles, 1, secureRng)[0] ?? null, pass: false });
  const free = game.seats.filter((s) => canPlay(game, s.id) && !blocked.includes(s.id)).map((s) => s.id);
  change({ picks: sample(free, count, secureRng), yes: null, number: null, pass: false });
}

/** Shows something else than what the rules would say, or another answer altogether. */
export const showYes = (yes: boolean): void => change({ yes });
export const showNumber = (number: number): void => change({ number });
export const showAnother = (): void => change({ round: (lessonStore.get()?.round ?? 0) + 1 });

/** Back to where somebody was tapped, or to where everybody fell asleep, for another go. */
export function onceMore(): void {
  const lesson = lessonStore.get();
  if (!lesson) return;
  const at = slidesFor(lesson).findIndex((s) => s.pick || s.scene.kind === 'wake');
  if (at >= 0) set({ ...clean(lesson.deck), actor: lesson.actor, at });
}
