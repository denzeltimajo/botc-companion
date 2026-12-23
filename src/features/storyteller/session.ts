import { act, createStore, enabledRoles, gameStore, settingsStore, showingStore, type Showing } from '../../app/store';
import type { ShowCard } from '../../game/cards';
import { TOKEN_LABEL } from '../../game/effects';
import { guideUrl } from '../../game/guideLink';
import { blankAnswer, fillAnswer, type Step } from '../../game/night';
import { toPublicState } from '../../game/publicState';
import { secureRng } from '../../game/random';
import type { Answer, TokenKind } from '../../game/types';
import { ScreenLink, type LinkSnapshot } from '../../net/screenLink';

export type Tab = 'players' | 'characters' | 'grimoire' | 'guide' | 'screen';

/** Storyteller view state. Never saved: a reload always opens with everything covered. */
export const tabStore = createStore<Tab>(gameStore.get().game.stage === 'setup' ? 'players' : 'grimoire');

/** Whether characters are visible on this phone. */
export const openStore = createStore(false);

// The players' guide ----------------------------------------------------------------------------

export function currentGuideUrl(): string {
  const { enabled, tips } = settingsStore.get();
  return guideUrl({ roles: enabled, tips }, location);
}

// The public screen -----------------------------------------------------------------------------

export const linkStore = createStore<LinkSnapshot>({ status: 'idle', code: '', info: null });

let link: ScreenLink | null = null;
export const screenLink = (): ScreenLink => (link ??= new ScreenLink((snapshot) => linkStore.set(snapshot)));

/** Sends the public picture whenever anything in it could have changed. Returns a function that stops. */
export function startBroadcast(): () => void {
  let queued = false;
  const push = () => {
    queued = false;
    const { controls, tips } = settingsStore.get();
    const showing = showingStore.get();
    screenLink().push(
      toPublicState(gameStore.get().game, controls, {
        card: showing?.on === 'screen' ? (showing.cards[showing.index] ?? null) : null,
        guide: currentGuideUrl(),
        tips,
        now: Date.now(),
        tokenLabel: (kind) => TOKEN_LABEL[kind as TokenKind],
      }),
    );
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(push);
  };
  queue();
  const stops = [gameStore.subscribe(queue), settingsStore.subscribe(queue), showingStore.subscribe(queue)];
  return () => stops.forEach((stop) => stop());
}

export const screenLinked = (): boolean => linkStore.get().status === 'linked';

// Cards for players -----------------------------------------------------------------------------

/** Shows cards to a woken player, on the public screen if the storyteller prefers that and one is connected. */
export function showCards(cards: ShowCard[], options: { step?: string; viewer?: string } = {}): void {
  if (cards.length === 0) return;
  const wantsScreen = settingsStore.get().showOn === 'screen' && screenLinked() && gameStore.get().game.stage === 'night';
  const showing: Showing = {
    cards,
    index: 0,
    on: wantsScreen ? 'screen' : 'phone',
    step: options.step ?? null,
    viewer: options.viewer ?? null,
  };
  showingStore.set(showing);
}

export const stopShowing = (): void => showingStore.set(null);

// Night answers ---------------------------------------------------------------------------------

/** Changes the answer for a step. `refill` works out whatever follows from the change. */
export function editAnswer(step: Step, patch: Partial<Answer>, refill: boolean, label = 'Change answer'): void {
  act(label, (game) => {
    const next = { ...(game.night.answers[step.key] ?? blankAnswer()), ...patch };
    game.night.answers[step.key] = refill ? fillAnswer(game, step, next, enabledRoles(), secureRng) : next;
  });
}
