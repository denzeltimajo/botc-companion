import { produce, setAutoFreeze } from 'immer';
import { useSyncExternalStore } from 'react';
import type { ShowCard } from '../game/cards';
import { createGame, followList, keepTold, rematch } from '../game/game';
import type { GuideConfig } from '../game/guideLink';
import { savedMusic, savedVolumes } from '../game/music';
import { DEFAULT_PRESET, OFFICIAL, catchUp, freeName, guideName, inOrder, isOfficial, sameRoles, type Preset } from '../game/presets';
import { PRACTICE_LIST } from '../game/practice';
import { defaultControls, type ScreenControls } from '../game/publicState';
import { secureRng, uid } from '../game/random';
import { isDemon, isRole } from '../game/roles';
import { LONGEST } from '../game/time';
import type { CountWay, Game, RoleId } from '../game/types';
import { videoOf } from '../game/youtube';

setAutoFreeze(true);

/** A value React can subscribe to. */
export function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  const store = {
    get: () => value,
    set(next: T) {
      if (Object.is(next, value)) return;
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    use<S>(select: (value: T) => S): S {
      return useSyncExternalStore(store.subscribe, () => select(value));
    },
  };
  return store;
}

export function read<T>(key: string, check: (value: unknown) => value is T): T | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return check(value) ? value : null;
  } catch {
    return null;
  }
}

export function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked. The game carries on in memory.
  }
}

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

// The game --------------------------------------------------------------------------------------

/** The app was once called Belfry. What it stores keeps that name, or everybody would lose their game and their settings. */
const GAME_KEY = 'belfry.game';
const HISTORY = 80;

interface GameState {
  game: Game;
  /** Earlier versions, newest last. */
  past: Array<{ game: Game; label: string }>;
}

const isGame = (value: unknown): value is Game => isObject(value) && value.v === 1 && Array.isArray(value.seats);

// A game saved by an older version of the app may lack something newer.
export const gameStore = createStore<GameState>({ game: { ...createGame(), ...read(GAME_KEY, isGame) }, past: [] });

/**
 * The real table, while the storyteller practices with an invented one. Everything on this phone works on the invented game
 * then. Everybody else goes on seeing the real one, and only the real one is ever saved.
 */
export const asideStore = createStore<(GameState & { controls: ScreenControls }) | null>(null);

/** The game that counts, for the public screen and the players' phones. */
export const realGame = (): Game => (asideStore.get() ?? gameStore.get()).game;

let saving: ReturnType<typeof setTimeout> | undefined;
function saveSoon(): void {
  if (asideStore.get()) return;
  clearTimeout(saving);
  saving = setTimeout(() => write(GAME_KEY, realGame()), 150);
}
const saveNow = () => {
  if (saving !== undefined) write(GAME_KEY, realGame());
};
addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveNow();
});

/**
 * Changes the game. The label names the step for the undo button.
 * Without a label the change is not undoable on its own, for things like the moving vote hand.
 */
export function act(label: string | null, recipe: (game: Game) => void): void {
  const { game, past } = gameStore.get();
  const next = produce(game, (draft) => {
    recipe(draft as Game);
  });
  if (next === game) return;
  gameStore.set({ game: next, past: label === null ? past : [...past.slice(1 - HISTORY), { game, label }] });
  saveSoon();
}

export function undo(): void {
  const { game, past } = gameStore.get();
  const last = past[past.length - 1];
  if (!last) return;
  gameStore.set({ game: produce(last.game, (draft) => keepTold(draft as Game, game)), past: past.slice(0, -1) });
  saveSoon();
}

// The next game ---------------------------------------------------------------------------------

/** A game that has made way for the next one. It is put away, not thrown away, because that may have been an accident. */
interface Before extends GameState {
  /** The game that has taken its place. */
  next: string;
}

const BEFORE_KEY = 'belfry.before';
const isBefore = (value: unknown): value is { game: Game; next: string } => isObject(value) && isGame(value.game) && typeof value.next === 'string';

function loadBefore(): Before | null {
  const saved = read(BEFORE_KEY, isBefore);
  return saved && { game: { ...createGame(), ...saved.game }, past: [], next: saved.next };
}

export const beforeStore = createStore<Before | null>(loadBefore());

/** What had been prepared for the next game when the storyteller went back to the one before. That may have been an accident, too. */
let prepared: { after: Game; next: GameState } | null = null;

/** The same people play again. */
export function playAgain(): void {
  const now = gameStore.get();
  const next = prepared?.after === now.game ? prepared.next : { game: rematch(now.game), past: [] };
  prepared = null;
  beforeStore.set({ ...now, next: next.game.id });
  write(BEFORE_KEY, { game: now.game, next: next.game.id });
  gameStore.set(next);
  saveSoon();
}

/** The game before this one, as long as nobody has been able to look at a new character. */
export const gameBefore = (game: Game, before: Before | null): Game | null => (before?.next === game.id && game.stage === 'setup' && !game.mayLook ? before.game : null);

/** Back to the game before this one, exactly as it was. */
export function goBack(): void {
  const now = gameStore.get();
  const before = beforeStore.get();
  if (!before || !gameBefore(now.game, before)) return;
  prepared = { after: before.game, next: now };
  gameStore.set({ game: before.game, past: before.past });
  saveSoon();
}

/** Other people, another table. */
export function clearTable(): void {
  prepared = null;
  beforeStore.set(null);
  write(BEFORE_KEY, null);
  gameStore.set({ game: createGame(), past: [] });
  saveSoon();
}

/** Something the players do on their own phones. It belongs to the real game, whatever is on this one. */
export function actReal(recipe: (game: Game) => void): void {
  const aside = asideStore.get();
  if (!aside) return act(null, recipe);
  const game = produce(aside.game, (draft) => recipe(draft as Game));
  if (game === aside.game) return;
  asideStore.set({ ...aside, game });
  write(GAME_KEY, game);
}

/** Puts the real table aside and plays another one. */
export function startPractice(game: Game): void {
  if (asideStore.get()) return;
  asideStore.set({ ...gameStore.get(), controls: settingsStore.get().controls });
  gameStore.set({ game, past: [] });
}

/** Back to the real table, exactly as it was. That goes for the public screen's settings, too. */
export function endPractice(): void {
  const aside = asideStore.get();
  if (!aside) return;
  const { controls, ...real } = aside;
  gameStore.set(real);
  asideStore.set(null);
  setSettings({ controls });
}

export const usePracticing = (): boolean => asideStore.use((aside) => aside !== null);

export const useGame = <S>(select: (game: Game) => S): S => gameStore.use((s) => select(s.game));

// Settings --------------------------------------------------------------------------------------

/** A video or a playlist on YouTube, for use as music. */
export interface MusicLink {
  /** See `game/youtube`. */
  id: string;
  /** Empty until the screen has found out. */
  name: string;
}

export interface Settings {
  /** Which set of characters is used. Everything about characters is about these, and leaves out all others. */
  preset: string;
  /** The storyteller's own sets. The ones that come with the app are not in here. */
  presets: Preset[];
  /** Characters in this game as far as the players know: the ones of the set that are listed in their guide. */
  enabled: RoleId[];
  /** Characters the storyteller has quietly left out of the random draw. Players still see them in the guide. */
  leftOut: RoleId[];
  /** Tips and tricks in the players' guide, for storytellers who want them there. */
  tips: boolean;
  /** A notepad in the players' guide. */
  notes: boolean;
  /** Players who joined by scanning may look at their character again from the guide. */
  lookAgain: boolean;
  /** Where cards for woken players appear once there is a public screen. Without one, there is only the phone. */
  showOn: 'phone' | 'screen';
  /** Where the list of characters is, for a player who has to name one. Tapping it on the phone is easier than pointing at it from afar. */
  pickOn: 'phone' | 'screen';
  /** How votes are counted. Counting raised hands comes first, because nobody can look at the table and at the phone at once. */
  countBy: CountWay;
  /** Brightness of the dark cards, 0.2 to 1. */
  glow: number;
  /** How a card on this phone is closed: slid like the lock screen of an old phone, held for a moment, or with a tap. */
  closeBy: 'slide' | 'hold' | 'tap';
  /** A time for the day's timer that the storyteller has set once and may want again, in seconds. */
  ownTime: number | null;
  /** Turns the storyteller's own ring, 0 to 1 clockwise. */
  turn: number;
  /** Music from YouTube, listed after the app's own. */
  links: MusicLink[];
  controls: ScreenControls;
  /** Last public screen, for rejoining. */
  screenCode: string;
  /** Has seen the way to the storyteller's tutorial, and followed it or not. */
  toured: boolean;
  /** Which defaults this phone has begun with, or been given since. See `newDefaults`. */
  defaults: number;
}

const SETTINGS_KEY = 'belfry.settings';
/** One more whenever something begins the other way round from now on. */
const DEFAULTS = 2;

const defaultSettings = (): Settings => ({
  preset: DEFAULT_PRESET.id,
  presets: [],
  enabled: [...DEFAULT_PRESET.roles],
  leftOut: [],
  tips: false,
  notes: true,
  lookAgain: true,
  showOn: 'screen',
  pickOn: 'phone',
  countBy: 'hands',
  glow: 0.6,
  closeBy: 'slide',
  ownTime: null,
  turn: 0,
  links: [],
  controls: defaultControls(),
  screenCode: '',
  toured: false,
  defaults: DEFAULTS,
});

/**
 * All settings are saved together, so an older phone has the old defaults saved as well, although nobody has ever chosen them.
 * It is given the new ones once, and keeps whatever is changed by hand after that.
 */
const newDefaults = (saved: Partial<Settings>, { tips, showOn, defaults }: Settings): Partial<Settings> => ((saved.defaults ?? 1) < 2 ? { tips, showOn, defaults } : {});

/** Characters may have been renamed or added since it was saved. */
function savedPreset(value: unknown): Preset[] {
  if (!isObject(value) || typeof value.id !== 'string' || typeof value.name !== 'string' || !Array.isArray(value.roles) || isOfficial(value.id)) return [];
  return [catchUp({ ...(value as unknown as Preset), roles: inOrder(value.roles.filter(isRole)) })];
}

const onList = (list: readonly RoleId[], saved: unknown): RoleId[] => (Array.isArray(saved) ? list.filter((id) => saved.includes(id)) : [...list]);

/** There is no game without a Demon, so at least one stays, whatever is switched off. */
const keepDemon = (list: readonly RoleId[], chosen: readonly RoleId[]): RoleId[] => (chosen.some(isDemon) ? [...chosen] : inOrder([...chosen, ...list.filter(isDemon)]));

const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= LONGEST;

/** A phone that dozes off while everybody talks may load the page again. The clock goes on, unless it has run out by now. */
function savedTimer(timer: ScreenControls['timer'] | undefined): ScreenControls['timer'] {
  const left = (timer?.endsAt ?? 0) - Date.now();
  return timer && left > 0 && left <= LONGEST * 1000 ? { endsAt: timer.endsAt, left: 0 } : null;
}

function loadSettings(): Settings {
  const base = defaultSettings();
  const saved = read(SETTINGS_KEY, (v): v is Partial<Settings> => isObject(v));
  if (!saved) return base;
  const presets = Array.isArray(saved.presets) ? saved.presets.flatMap(savedPreset) : base.presets;
  // Older versions only had Trouble Brewing, and did not say so.
  const { id: preset, roles } = [...OFFICIAL, ...presets].find((p) => p.id === saved.preset) ?? DEFAULT_PRESET;
  const leftOut = Array.isArray(saved.leftOut) ? onList(roles, saved.leftOut) : base.leftOut;
  // Nobody has switched off what was not there yet.
  const before = Array.isArray(saved.presets) ? saved.presets.find((p) => isObject(p) && p.id === preset) : undefined;
  const fresh = isObject(before) && Array.isArray(before.roles) ? roles.filter((id) => !(before.roles as unknown[]).includes(id)) : [];
  return {
    ...base,
    ...saved,
    ...newDefaults(saved, base),
    preset,
    presets,
    enabled: keepDemon(roles, roles.filter((id) => fresh.includes(id) || onList(roles, saved.enabled).includes(id))),
    leftOut: roles.filter(isDemon).every((id) => leftOut.includes(id)) ? leftOut.filter((id) => !isDemon(id)) : leftOut,
    links: Array.isArray(saved.links) ? saved.links.filter((l) => isObject(l) && typeof l.id === 'string' && typeof l.name === 'string' && videoOf(l.id) !== null) : base.links,
    controls: { ...base.controls, ...saved.controls, music: savedMusic(saved.controls), volumes: savedVolumes(saved.controls), timer: savedTimer(saved.controls?.timer) },
    ownTime: isTime(saved.ownTime) ? saved.ownTime : null,
  };
}

export const settingsStore = createStore<Settings>(loadSettings());

export function setSettings(patch: Partial<Settings>): void {
  settingsStore.set({ ...settingsStore.get(), ...patch });
  write(SETTINGS_KEY, settingsStore.get());
}

export function setControls(patch: Partial<ScreenControls>): void {
  setSettings({ controls: { ...settingsStore.get().controls, ...patch } });
}

export const useSettings = <S>(select: (settings: Settings) => S): S => settingsStore.use(select);

let enabledCache: { list: RoleId[]; set: ReadonlySet<RoleId> } | null = null;
/** The characters in the players' guide as a set. Stable while the list does not change. */
export function enabledRoles(): ReadonlySet<RoleId> {
  // The invented table has characters of its own.
  if (asideStore.get()) return PRACTICE_LIST;
  const list = settingsStore.get().enabled;
  if (enabledCache?.list !== list) enabledCache = { list, set: new Set(list) };
  return enabledCache!.set;
}

/** What the players' guide is about, for its link. */
export function guideConfig(): GuideConfig {
  const { enabled, tips, notes } = settingsStore.get();
  return { roles: enabled, tips, notes, ...guideName(currentPreset()) };
}

/** Whether taking these away would leave no Demon among the others. */
const lastDemon = (list: readonly RoleId[], ids: readonly RoleId[]): boolean => !list.some((id) => isDemon(id) && !ids.includes(id));

/** Characters the random draw may use. */
export function drawPool(): ReadonlySet<RoleId> {
  const { enabled, leftOut } = settingsStore.get();
  return new Set(enabled.filter((id) => !leftOut.includes(id)));
}

/** Lets characters into the random draw, or leaves them out. Letting in one that is switched off in the guide switches it on. */
export function allowRoles(ids: readonly RoleId[], allowed: boolean): void {
  const { enabled, leftOut } = settingsStore.get();
  const list = currentPreset().roles;
  if (allowed) setSettings({ leftOut: leftOut.filter((id) => !ids.includes(id)), enabled: list.filter((id) => enabled.includes(id) || ids.includes(id)) });
  else if (!ids.some(isDemon) || !lastDemon([...drawPool()], ids)) setSettings({ leftOut: list.filter((id) => leftOut.includes(id) || ids.includes(id)) });
}

/** Shows characters in the players' guide, or takes them out of it. */
export function listRoles(ids: readonly RoleId[], listed: boolean): void {
  const { enabled } = settingsStore.get();
  if (!listed && ids.some(isDemon) && lastDemon(enabled, ids)) return;
  const next = currentPreset().roles.filter((r) => (ids.includes(r) ? listed : enabled.includes(r)));
  if (next.length !== enabled.length) setSettings({ enabled: next });
}

/** Lists a character that is about to be in the game. One that is not in the set at all is added to it. */
export function listRole(id: RoleId): void {
  if (!currentPreset().roles.includes(id)) changePreset([id], true);
  listRoles([id], true);
}

// Sets of characters ----------------------------------------------------------------------------

export const allPresets = ({ presets }: Pick<Settings, 'presets'> = settingsStore.get()): Preset[] => [...OFFICIAL, ...presets];
/** The set in use. */
export const currentPreset = (settings: Settings = settingsStore.get()): Preset => allPresets(settings).find((p) => p.id === settings.preset) ?? DEFAULT_PRESET;
export const usePreset = (): Preset => settingsStore.use(currentPreset);

/** The table that is being set up goes along with it. */
const follow = (): void => actReal((game) => followList(game, new Set(currentPreset().roles), enabledRoles(), secureRng));

/** Plays with another set. It starts out with everything in the guide and everything in the draw. */
export function choosePreset(id: string): void {
  const next = allPresets().find((p) => p.id === id);
  if (!next || next === currentPreset()) return;
  setSettings({ preset: id, enabled: [...next.roles], leftOut: [] });
  follow();
}

/** Adds one of the storyteller's own. In the middle of a game it can only be put with the others. */
export function addPreset(preset: Omit<Preset, 'id'>, use = true): Preset {
  const { presets } = settingsStore.get();
  const added = { ...preset, id: uid(), name: freeName(preset.name, presets) };
  setSettings({ presets: [...presets, added] });
  if (use) choosePreset(added.id);
  return added;
}

/**
 * Adds characters to the set in use, or takes them out. Those that come with the app never change: the first change makes a
 * copy, which belongs to the storyteller. There is nothing to save, and changing everything back removes the copy again.
 */
export function changePreset(ids: readonly RoleId[], on: boolean): void {
  const { presets, enabled, leftOut } = settingsStore.get();
  const now = currentPreset();
  const roles = inOrder(on ? [...now.roles, ...ids] : now.roles.filter((id) => !ids.includes(id)));
  if (sameRoles(roles, now.roles)) return;
  const origin = OFFICIAL.find((p) => p.id === now.from);
  let next: Pick<Settings, 'preset' | 'presets'>;
  if (isOfficial(now.id)) {
    const copy: Preset = { id: uid(), name: freeName(`My ${now.name}`, presets), roles, from: now.id };
    next = { preset: copy.id, presets: [...presets, copy] };
  } else if (origin && sameRoles(origin.roles, roles)) next = { preset: origin.id, presets: presets.filter((p) => p.id !== now.id) };
  else next = { preset: now.id, presets: presets.map((p) => (p.id === now.id ? { ...p, roles } : p)) };
  setSettings({ ...next, enabled: keepDemon(roles, roles.filter((id) => enabled.includes(id) || (on && ids.includes(id)))), leftOut: roles.filter((id) => leftOut.includes(id)) });
  follow();
}

export function renamePreset(id: string, name: string): void {
  const { presets } = settingsStore.get();
  // With a name of its own it is no longer just a changed copy.
  setSettings({ presets: presets.map(({ from, ...p }) => (p.id === id ? { ...p, name: freeName(name, presets, id) } : { ...p, ...(from ? { from } : {}) })) });
}

export function removePreset(id: string): void {
  const now = currentPreset();
  if (now.id === id) choosePreset(now.from ?? DEFAULT_PRESET.id);
  setSettings({ presets: settingsStore.get().presets.filter((p) => p.id !== id) });
}

// Music -----------------------------------------------------------------------------------------

/** Adds a link to the list of music. */
export function addLink(id: string, name: string): void {
  const { links } = settingsStore.get();
  setSettings({ links: links.some((l) => l.id === id) ? links.map((l) => (l.id === id ? { id, name: name || l.name } : l)) : [...links, { id, name }] });
}

/** Takes a link off the list. Wherever it was playing, the app's own music comes back. */
export function removeLink(id: string): void {
  const { links, controls } = settingsStore.get();
  const own = defaultControls().music;
  const { night, day } = controls.music;
  setSettings({ links: links.filter((l) => l.id !== id), controls: { ...controls, music: { night: night === id ? own.night : night, day: day === id ? own.day : day } } });
}

// What is on screen right now -------------------------------------------------------------------

export interface Showing {
  /** Goes up with every showing, so each one starts clean. */
  id: number;
  cards: ShowCard[];
  index: number;
  on: 'phone' | 'screen';
  /** The night step this belongs to, so a choice made on the card can be filed. */
  step: string | null;
  /** Asking the player to choose, or telling them something. Null for a card that belongs to no step. */
  part: 'question' | 'answer' | null;
  /** Who is looking at it. */
  viewer: string | null;
}

/** A card currently shown to a player. Never saved, so a reload always lands back in a safe place. */
export const showingStore = createStore<Showing | null>(null);

export const currentCard = (showing: Showing | null): ShowCard | null => showing?.cards[showing.index] ?? null;
