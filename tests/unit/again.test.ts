import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, endGame, newSeat } from '../../src/game/game';
import type { PublicScene } from '../../src/game/publicState';
import type { Game } from '../../src/game/types';

/** What the store needs of a browser. */
function browser(saved: Record<string, string> = {}) {
  const items = new Map(Object.entries(saved));
  vi.stubGlobal('localStorage', { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) });
  vi.stubGlobal('addEventListener', () => undefined);
  vi.stubGlobal('document', { addEventListener: () => undefined, visibilityState: 'visible' });
  return items;
}

/** The app as it opens, with whatever has been saved. */
async function open(saved?: Record<string, string>) {
  const items = browser(saved);
  vi.resetModules();
  return { items, ...(await import('../../src/app/store')) };
}

type App = Awaited<ReturnType<typeof open>>;

const finished = (): Game => {
  const game = createGame(['Ana', 'Ben', 'Cleo', 'Dana', 'Eli'].map((name) => newSeat('player', name)));
  (['empath', 'monk', 'saint', 'poisoner', 'imp'] as const).forEach((role, i) => Object.assign(game.seats[i]!, { role, told: role }));
  Object.assign(game, { stage: 'day', cycle: 3, mayLook: true });
  return game;
};

/** Up to the moment when somebody has won. */
function play(app: App): Game {
  app.gameStore.set({ game: finished(), past: [] });
  app.act('End the game', (g) => endGame(g, { team: 'good', reason: 'The Demon is dead.' }));
  return app.gameStore.get().game;
}

const names = (game: Game) => game.seats.map((s) => s.name);
const current = (app: App) => app.gameStore.get().game;
const way = (app: App) => app.gameBefore(current(app), app.beforeStore.get());

describe('playing again', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps the people and starts afresh', async () => {
    const app = await open();
    const over = play(app);
    app.playAgain();
    expect(current(app).id).not.toBe(over.id);
    expect(current(app).stage).toBe('setup');
    expect(names(current(app))).toEqual(names(over));
    expect(current(app).seats.every((s) => s.role === null)).toBe(true);
  });

  it('has a way back to the finished game, with every character and every step to undo', async () => {
    const app = await open();
    const over = play(app);
    const { past } = app.gameStore.get();
    app.playAgain();
    expect(way(app)).toBe(over);
    app.goBack();
    expect(current(app)).toBe(over);
    expect(app.gameStore.get().past).toBe(past);
    expect(way(app)).toBeNull();
    app.undo();
    expect(current(app).stage).toBe('day');
  });

  it('never undoes its way into the game before', async () => {
    const app = await open();
    play(app);
    app.playAgain();
    app.act('Put in the Chef', (g) => void g.bag.push('chef'));
    app.undo();
    app.undo();
    app.undo();
    expect(current(app).stage).toBe('setup');
    expect(current(app).bag).toEqual([]);
  });

  it('loses nothing of the next game when the way back was the accident', async () => {
    const app = await open();
    play(app);
    app.playAgain();
    app.act('Add player', (g) => void g.seats.push(newSeat('player', 'Farah')));
    app.act('Put in the Chef', (g) => void g.bag.push('chef'));
    const prepared = current(app);
    app.goBack();
    app.playAgain();
    expect(current(app)).toBe(prepared);
    app.undo();
    expect(current(app).bag).toEqual([]);
    expect(names(current(app))).toContain('Farah');
    expect(way(app)?.stage).toBe('over');
  });

  it('follows the finished game if something has changed there in the meantime', async () => {
    const app = await open();
    play(app);
    app.playAgain();
    app.act('Put in the Chef', (g) => void g.bag.push('chef'));
    app.goBack();
    app.act('Rename', (g) => void (g.seats[0]!.name = 'Anna'));
    app.playAgain();
    expect(names(current(app))[0]).toBe('Anna');
    expect(current(app).bag).toEqual([]);
  });

  it('still finds the way back after the page has been loaded again', async () => {
    const before = await open();
    const over = play(before);
    before.playAgain();
    vi.runAllTimers();
    const app = await open(Object.fromEntries(before.items));
    expect(current(app).stage).toBe('setup');
    expect(way(app)?.id).toBe(over.id);
    app.goBack();
    expect(current(app)).toEqual(over);
    vi.runAllTimers();
    // And the finished game is the one that is saved now.
    const again = await open(Object.fromEntries(app.items));
    expect(current(again)).toEqual(over);
    expect(way(again)).toBeNull();
  });

  it('closes the way back once players may look at their new characters', async () => {
    const app = await open();
    play(app);
    app.playAgain();
    app.act('Deal characters', (g) => g.seats.forEach((s) => (s.role = 'chef')));
    expect(way(app)).not.toBeNull();
    app.act('Let everyone look', (g) => void (g.mayLook = true));
    expect(way(app)).toBeNull();
    const game = current(app);
    app.goBack();
    expect(current(app)).toBe(game);
    app.act('Begin the first night', (g) => void Object.assign(g, { stage: 'night', mayLook: false }));
    expect(way(app)).toBeNull();
  });

  it('leads back to the last game only, and never to other people', async () => {
    const app = await open();
    const first = play(app);
    app.playAgain();
    app.act(null, (g) => void Object.assign(g, { stage: 'over', win: { team: 'evil', reason: 'Only two are left.' } }));
    const second = current(app);
    app.playAgain();
    expect(way(app)).toBe(second);
    expect(way(app)).not.toBe(first);
    app.clearTable();
    expect(way(app)).toBeNull();
    expect(current(app).seats).toEqual([]);
    vi.runAllTimers();
    expect(app.items.get('belfry.before')).toBe('null');
  });

  it('can do without whatever is broken in the storage', async () => {
    for (const saved of ['{', '7', 'null', '{"next":"x"}', '{"game":{"v":1},"next":"x"}', '{"game":{"v":1,"seats":[]}}']) {
      const app = await open({ 'belfry.before': saved });
      expect(way(app), saved).toBeNull();
      app.playAgain();
      expect(way(app), saved).not.toBeNull();
    }
  });
});

describe('the sound of an ending', () => {
  const after = async (...scenes: Array<PublicScene | 'practice night'>) => {
    browser();
    const { endingAhead } = await import('../../src/features/screen/useScreenSound');
    vi.unstubAllGlobals();
    return scenes.reduce((ahead, scene) => endingAhead(ahead, scene === 'practice night' ? { scene: 'night', practice: true } : { scene, practice: false }), true);
  };

  it('is there at the end of every game', async () => {
    expect(await after('lobby', 'join', 'night', 'card', 'wake', 'news', 'day', 'vote', 'execution')).toBe(true);
    expect(await after('over', 'lobby', 'night', 'day', 'execution', 'question')).toBe(true);
    // The end was a mistake, and the game goes on.
    expect(await after('over', 'day')).toBe(true);
    // A screen that joins in the middle, while it shows something else.
    expect(await after('guide')).toBe(true);
    expect(await after('day', 'message')).toBe(true);
  });

  it('is not there when the storyteller only comes back to a finished game', async () => {
    expect(await after('day', 'over', 'lobby')).toBe(false);
    expect(await after('day', 'over', 'join')).toBe(false);
    expect(await after('day', 'over', 'guide', 'message', 'blank', 'lesson')).toBe(false);
    expect(await after('day', 'over', 'practice night')).toBe(false);
    expect(await after('lobby')).toBe(false);
  });
});
