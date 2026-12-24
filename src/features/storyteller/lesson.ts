import { createStore } from '../../app/store';
import { isDeck, slidesOf, type DeckId, type Lesson, type Slide } from '../../game/lessons';

const KEY = 'belfry.lesson';

type Place = 'screen' | 'phone';

/**
 * Survives a reload, so that a phone that dozes off in the middle of a tutorial does not end it for everybody. Where it was
 * shown is part of that: a tutorial for one player's eyes must not turn up on the public screen afterwards.
 */
function load(): { lesson: Lesson; place: Place } | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as (Lesson & { place?: Place }) | null;
    if (!saved || !isDeck(saved.deck) || !(Number.isInteger(saved.at) && saved.at >= 0) || !Array.isArray(saved.picks) || !Number.isInteger(saved.seed)) return null;
    const { place, ...lesson } = saved;
    return { lesson, place: place === 'phone' ? 'phone' : 'screen' };
  } catch {
    return null;
  }
}
const before = load();

/** The tutorial being presented. It goes to the public screen if there is one, and otherwise fills this phone. */
export const lessonStore = createStore<Lesson | null>(before?.lesson ?? null);

/** The list of tutorials is open. */
export const tutorialsStore = createStore(lessonStore.get() !== null);

/** Slides go to the public screen whenever there is one. Kept on the phone, they are for somebody with a question of their own. */
export const placeStore = createStore<Place>(before?.place ?? 'screen');
placeStore.subscribe(() => save(lessonStore.get()));

/** The tutorial everybody can see. */
export const lessonOnScreen = (): Lesson | null => (placeStore.get() === 'screen' ? lessonStore.get() : null);

function set(lesson: Lesson | null): void {
  lessonStore.set(lesson);
  save(lesson);
}

function save(lesson: Lesson | null): void {
  try {
    if (lesson) sessionStorage.setItem(KEY, JSON.stringify({ ...lesson, place: placeStore.get() }));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Private browsing: it lasts until the page is closed.
  }
}

export const slidesFor = (lesson: Lesson): Slide[] => slidesOf(lesson.deck, lesson);

export const startLesson = (deck: DeckId): void => set({ deck, at: 0, picks: [], seed: 1 });
export const stopLesson = (): void => set(null);

export function goToSlide(at: number): void {
  const lesson = lessonStore.get();
  if (lesson) set({ ...lesson, at: Math.max(0, Math.min(at, slidesFor(lesson).length - 1)) });
}

export const previousSlide = (): void => {
  const lesson = lessonStore.get();
  if (lesson) goToSlide(lesson.at - 1);
};

/**
 * On to the next slide, and out after the last. Where somebody has to be chosen first, an example is filled in, so that
 * everybody sees who is being pointed at before they see what comes of it.
 */
export function nextSlide(): void {
  const lesson = lessonStore.get();
  if (!lesson) return;
  const slides = slidesFor(lesson);
  const pick = slides[lesson.at]?.pick;
  if (pick && lesson.picks.length < pick.count) set({ ...lesson, picks: pick.example });
  else if (lesson.at >= slides.length - 1) stopLesson();
  else goToSlide(lesson.at + 1);
}

/** Somebody points at this player, or changes their mind. */
export function tapPerson(id: string): void {
  const lesson = lessonStore.get();
  const pick = lesson && slidesFor(lesson)[lesson.at]?.pick;
  if (!lesson || !pick || pick.blocked.includes(id)) return;
  const picks = lesson.picks.includes(id) ? lesson.picks.filter((p) => p !== id) : [...lesson.picks, id].slice(-pick.count);
  set({ ...lesson, picks });
}

/** The same slide with other people. */
export function anotherExample(): void {
  const lesson = lessonStore.get();
  if (lesson) set({ ...lesson, seed: lesson.seed + 1 });
}

/** Back to where somebody was chosen, to see what happens with somebody else. */
export function chooseAgain(): void {
  const lesson = lessonStore.get();
  if (!lesson) return;
  const at = slidesFor(lesson).findIndex((s) => s.pick);
  if (at >= 0) set({ ...lesson, at, picks: [] });
}
