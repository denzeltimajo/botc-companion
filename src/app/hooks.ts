import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

/** Keeps the display awake while `active`. The browser drops the lock when the page is hidden, so ask again on return. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const request = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (stopped) void lock.release();
      } catch {
        // Low battery or an unsupported browser. Nothing else depends on it.
      }
    };
    void request();
    document.addEventListener('visibilitychange', request);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, [active]);
}

export function useSize<T extends Element>(): [RefObject<T | null>, { width: number; height: number }] {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

/** The same for an element that may come and go: pass the first value as its `ref`. */
export function useSizeOf<T extends Element>(): [(element: T | null) => (() => void) | undefined, { width: number; height: number }] {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const measure = useCallback((element: T | null) => {
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [measure, size];
}

/**
 * A hold is over while the finger is still on the glass, and it often changes what is underneath. When the finger lifts,
 * phones report a tap on whatever is there by then. Nobody meant that one, so taps do not count until a finger goes down again.
 */
export function ignoreLift(): void {
  const strays = ['mousedown', 'mouseup', 'click'];
  const drop = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const stop = (event: Event) => {
    if (event instanceof KeyboardEvent && event.repeat) return;
    for (const type of strays) removeEventListener(type, drop, true);
    removeEventListener('pointerdown', stop, true);
    removeEventListener('keydown', stop, true);
  };
  for (const type of strays) addEventListener(type, drop, true);
  addEventListener('pointerdown', stop, true);
  addEventListener('keydown', stop, true);
}

/** The second half of a double tap was meant for something that is gone by now, not for what has turned up in its place. */
export function ignoreTaps(ms: number): void {
  const drop = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  addEventListener('click', drop, true);
  setTimeout(() => removeEventListener('click', drop, true), ms);
}

/** True while a finger, mouse button, Space or Enter is held on the element. Releasing or sliding off ends it. */
export function useHeld(): { held: boolean; props: HoldProps } {
  const [held, setHeld] = useState(false);
  const stop = useCallback(() => setHeld(false), []);
  useEffect(() => {
    if (!held) return;
    // Never leave something private open because an event got lost.
    addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, [held, stop]);
  return {
    held,
    props: {
      onPointerDown: (e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setHeld(true);
      },
      onPointerUp: () => {
        ignoreLift();
        stop();
      },
      onPointerCancel: stop,
      onLostPointerCapture: stop,
      onContextMenu: (e) => e.preventDefault(),
      onKeyDown: (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          setHeld(true);
        }
      },
      onKeyUp: stop,
      onBlur: stop,
    },
  };
}

export interface HoldProps {
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onLostPointerCapture: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  onKeyUp: () => void;
  onBlur: () => void;
}

/** Runs `done` once the element has been held for `ms`. Protects against accidental taps by a player. */
export function useHoldToConfirm(done: () => void, ms = 700): { held: boolean; props: HoldProps } {
  const { held, props } = useHeld();
  const callback = useRef(done);
  callback.current = done;
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => {
      ignoreLift();
      callback.current();
    }, ms);
    return () => clearTimeout(timer);
  }, [held, ms]);
  return { held, props };
}

/** True once `ms` have passed since the component appeared. For buttons that turn up right under a finger. */
export function useReady(ms: number): boolean {
  const [ready, setReady] = useState(ms <= 0);
  useEffect(() => {
    if (ms <= 0) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Counts from when it can be seen. A slow phone may take a moment to draw the page around it.
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setReady(true), ms);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [ms]);
  return ready;
}

/** Whole seconds until then, counting down to 0, by `performance.now()`, which nobody can set. For a button that has to wait. */
export function useCountdown(until: number): number {
  const [, next] = useState(0);
  const left = Math.max(0, until - performance.now());
  // After every render, because every one of them has looked at the clock.
  useEffect(() => {
    if (left === 0) return;
    const timer = setTimeout(() => next((n) => n + 1), left % 1000 || 1000);
    return () => clearTimeout(timer);
  });
  return Math.ceil(left / 1000);
}

/** Re-renders on an interval while `active`, for clocks. */
export function useNow(active: boolean, ms = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [active, ms]);
  return now;
}

const isTyping = (element: Element | null): boolean =>
  element instanceof HTMLTextAreaElement || (element instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'file', 'button'].includes(element.type));

/**
 * For pages that fill the window and never scroll as a whole. An iPhone pushes such a page up to make room for its keyboard,
 * and does not always bring it back. Once nobody is typing any more, the page belongs at the top.
 */
export function useBackInPlace(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = () => {
      clearTimeout(timer);
      // The keyboard takes a moment to slide out, and another field may be next.
      timer = setTimeout(() => {
        if (!isTyping(document.activeElement)) scrollTo(0, 0);
      }, 300);
    };
    addEventListener('focusout', settle);
    return () => {
      clearTimeout(timer);
      removeEventListener('focusout', settle);
    };
  }, []);
}

/** Whether something is true of this device or this window, such as `(pointer: fine)`, also after it has changed. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = matchMedia(query);
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}

/** Colours the phone's status bar to match the page. */
export function useThemeColor(color: string | null): void {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta || color === null) return;
    const before = meta.content;
    meta.content = color;
    return () => {
      meta.content = before;
    };
  }, [color]);
}

const enlarged = (): number => Math.max(1, Math.min(Math.max(innerWidth, innerHeight) / 1920, Math.min(innerWidth, innerHeight) / 1080));

/**
 * How much larger than Full HD this window is. A 4K television may report four times as many dots, and everything with a fixed
 * size would come out at half its size: lines too thin to see, and names too small to read from the sofa. Pages meant for a
 * television are laid out as if it were Full HD, and enlarged by this factor as a whole.
 */
export function useEnlarged(): number {
  const [factor, setFactor] = useState(enlarged);
  useEffect(() => {
    const update = () => setFactor(enlarged());
    addEventListener('resize', update);
    return () => removeEventListener('resize', update);
  }, []);
  return factor;
}
