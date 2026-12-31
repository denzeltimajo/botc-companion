import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstSize } from '../../src/features/guide/useGuideSize';
import { decodeGuide, encodeGuide } from '../../src/game/guideLink';
import { open, type App } from './browser';

const settings = (app: App) => app.settingsStore.get();
/** The same phone the next time the app is opened. */
const again = (app: App) => open(Object.fromEntries(app.items));

describe('what the app begins with', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('has no tips in the guide, and cards on the public screen', async () => {
    const app = await open();
    expect(settings(app)).toMatchObject({ tips: false, showOn: 'screen', pickOn: 'phone' });
    expect(decodeGuide(encodeGuide(app.guideConfig()))!.tips).toBe(false);
  });

  it('has a notepad in the guide, also on phones from before there was one, until the storyteller switches it off', async () => {
    const app = await open({ 'belfry.settings': JSON.stringify({ tips: true, asked: true }) });
    expect(settings(app).notes).toBe(true);
    expect(decodeGuide(encodeGuide(app.guideConfig()))!.notes).toBe(true);
    app.setSettings({ notes: false });
    const later = await again(app);
    expect(settings(later).notes).toBe(false);
    expect(decodeGuide(encodeGuide(later.guideConfig()))!.notes).toBe(false);
  });

  it('remembers what the storyteller changes', async () => {
    const app = await open();
    app.setSettings({ tips: true });
    app.setSettings({ showOn: 'phone' });
    const later = await again(app);
    expect(settings(later)).toMatchObject({ tips: true, showOn: 'phone' });
    expect(decodeGuide(encodeGuide(later.guideConfig()))!.tips).toBe(true);
    later.setSettings({ glow: 0.4 });
    expect(settings(await again(later))).toMatchObject({ tips: true, showOn: 'phone', glow: 0.4 });
  });

  it('gives a phone from before the new defaults once, and leaves everything else alone', async () => {
    const before = { tips: true, showOn: 'phone', asked: true, pickOn: 'screen', closeBy: 'tap', glow: 0.8, ownTime: 420, toured: true, lookAgain: false, screenCode: 'AB12' };
    const app = await open({ 'belfry.settings': JSON.stringify(before) });
    const { tips, showOn, asked, ...rest } = before;
    expect(settings(app)).toMatchObject({ ...rest, tips: false, showOn: 'screen' });
    // Opened once more before anything has been saved, and then with something saved.
    const later = await again(app);
    expect(settings(later)).toMatchObject({ tips: false, showOn: 'screen' });
    later.setSettings({ showOn: 'phone' });
    later.setSettings({ tips: true });
    expect(settings(await again(later))).toMatchObject({ ...rest, tips: true, showOn: 'phone' });
  });

  it('keeps tips off for whoever had already switched them off', async () => {
    const app = await open({ 'belfry.settings': JSON.stringify({ tips: false, showOn: 'screen' }) });
    expect(settings(app)).toMatchObject({ tips: false, showOn: 'screen' });
  });
});

describe('the size of the guide to begin with', () => {
  it.each([
    ['a small iPhone', 320, 568],
    ['an iPhone', 390, 844],
    ['the largest iPhone', 440, 956],
    ['an Android phone', 412, 915],
    ['a phone on its side', 844, 390],
    ['a large phone with large letters', 480, 1040],
  ])('is S on %s', (_, width, height) => expect(firstSize(true, width, height)).toBe('s'));

  it.each([
    ['the smallest tablet', 600, 960],
    ['an iPad mini', 744, 1133],
    ['an iPad', 820, 1180],
    ['a tablet on its side', 1366, 1024],
    ['a phone that has been unfolded', 690, 829],
    ['a laptop with a touchscreen', 1366, 768],
  ])('is M on %s', (_, width, height) => expect(firstSize(true, width, height)).toBe('m'));

  it('is M on any computer, however little fits on its screen', () => {
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [911, 512],
      [500, 400],
    ] as const)
      expect(firstSize(false, width, height)).toBe('m');
  });
});
