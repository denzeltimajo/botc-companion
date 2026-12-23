import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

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

/** Re-renders on an interval while `active`, for clocks. */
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
