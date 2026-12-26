import { produce, setAutoFreeze } from 'immer';
import { useSyncExternalStore } from 'react';
import type { ShowCard } from '../game/cards';
import { createGame, keepTold } from '../game/game';
import { savedMusic, savedVolumes } from '../game/music';
import { defaultControls, type ScreenControls } from '../game/publicState';
import { ROLE_IDS, type Game, type RoleId } from '../game/types';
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

/** Replaces the whole game, for example to start again. */
export function replaceGame(game: Game): void {
  gameStore.set({ game, past: [] });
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
  /** Characters in this game as far as the players know: the ones listed in their guide. */
  enabled: RoleId[];
  /** Characters the storyteller has quietly left out of the random draw. Players still see them in the guide. */
  leftOut: RoleId[];
  /** Tips and tricks in the players' guide. */
  tips: boolean;
  /** Players who joined by scanning may look at their character again from the guide. */
  lookAgain: boolean;
  /** Where cards for woken players appear. */
  showOn: 'phone' | 'screen';
  /** The storyteller has been asked about that. */
  asked: boolean;
  /** Who counts the votes: the storyteller, by pointing at everyone, or a hand that goes round by itself. */
  count: 'hand' | 'clock';
  /** Brightness of the dark cards, 0.2 to 1. */
  glow: number;
  /** Turns the storyteller's own ring, 0 to 1 clockwise. */
  turn: number;
  /** Music from YouTube, listed after the app's own. */
  links: MusicLink[];
  controls: ScreenControls;
  /** Last public screen, for rejoining. */
  screenCode: string;
  /** Has seen the way to the storyteller's tutorial, and followed it or not. */
  toured: boolean;
}

const SETTINGS_KEY = 'belfry.settings';

const defaultSettings = (): Settings => ({
  enabled: [...ROLE_IDS],
  leftOut: [],
  tips: true,
  lookAgain: true,
  showOn: 'phone',
  asked: false,
  count: 'hand',
  glow: 0.6,
  turn: 0,
  links: [],
  controls: defaultControls(),
  screenCode: '',
  toured: false,
});

function loadSettings(): Settings {
  const base = defaultSettings();
  const saved = read(SETTINGS_KEY, (v): v is Partial<Settings> => isObject(v));
  if (!saved) return base;
  return {
    ...base,
    ...saved,
    enabled: Array.isArray(saved.enabled) ? ROLE_IDS.filter((id) => saved.enabled!.includes(id) || id === 'imp') : base.enabled,
    leftOut: Array.isArray(saved.leftOut) ? ROLE_IDS.filter((id) => saved.leftOut!.includes(id) && id !== 'imp') : base.leftOut,
    links: Array.isArray(saved.links) ? saved.links.filter((l) => isObject(l) && typeof l.id === 'string' && typeof l.name === 'string' && videoOf(l.id) !== null) : base.links,
    controls: { ...base.controls, ...saved.controls, music: savedMusic(saved.controls), volumes: savedVolumes(saved.controls), timer: null },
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
/** The enabled characters as a set. Stable while the list does not change. */
export function enabledRoles(): ReadonlySet<RoleId> {
  const list = settingsStore.get().enabled;
  if (enabledCache?.list !== list) enabledCache = { list, set: new Set(list) };
  return enabledCache!.set;
}

export function toggleRole(id: RoleId): void {
  // There is only one Demon, so it cannot be switched off.
  if (id === 'imp') return;
  const { enabled } = settingsStore.get();
  setSettings({ enabled: ROLE_IDS.filter((r) => (r === id ? !enabled.includes(r) : enabled.includes(r))) });
}

/** Characters the random draw may use. */
export function drawPool(): ReadonlySet<RoleId> {
  const { enabled, leftOut } = settingsStore.get();
  return new Set(enabled.filter((id) => !leftOut.includes(id)));
}

/** Lets characters into the random draw, or leaves them out. Letting in one that is switched off in the guide switches it on. */
export function allowRoles(ids: readonly RoleId[], allowed: boolean): void {
  const { enabled, leftOut } = settingsStore.get();
  // There is only one Demon, so it is always in.
  const changes = (id: RoleId) => ids.includes(id) && id !== 'imp';
  setSettings({
    leftOut: ROLE_IDS.filter((id) => (changes(id) ? !allowed : leftOut.includes(id))),
    enabled: allowed ? ROLE_IDS.filter((id) => enabled.includes(id) || changes(id)) : enabled,
  });
}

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

/** Shows characters in the players' guide, or takes them out of it. */
export function listRoles(ids: readonly RoleId[], listed: boolean): void {
  const { enabled } = settingsStore.get();
  // There is only one Demon, so it is always listed.
  const next = ROLE_IDS.filter((r) => (ids.includes(r) && r !== 'imp' ? listed : enabled.includes(r)));
  if (next.length !== enabled.length) setSettings({ enabled: next });
}

/** Lists a character that is about to be in the game. */
export const listRole = (id: RoleId): void => listRoles([id], true);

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
