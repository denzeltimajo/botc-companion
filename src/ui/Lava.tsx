import { useEffect, useRef } from 'react';
import { SIDE, blobsAt, lavaPath } from './lava';

/** So slow that more pictures than this would not look any smoother. */
const EVERY_MS = 1000 / 30;
/** The moment a lamp begins with, and the one it stays at when nothing may move. */
const FIRST_S = 132;

/**
 * A lava lamp behind everything else. It fills the element it is in, and takes its color from the text. All lamps on a device
 * go by the same clock, so one that comes after another goes on where that has been. It rests while nobody can see it, and
 * stands still for anyone who has asked their device for less movement.
 */
export function Lava({ className }: { className?: string }) {
  const lamp = useRef<SVGSVGElement>(null);
  const line = useRef<SVGPathElement>(null);

  useEffect(() => {
    // Kept here, because one more picture may be due after the page has let go of them.
    const element = lamp.current!;
    const path = line.current!;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let [width, height] = [0, 0];
    let seen = true;
    let last = 0;
    let frame = 0;

    const draw = (now: number) => {
      last = now;
      path.setAttribute('d', lavaPath(blobsAt(FIRST_S + (calm.matches ? 0 : now / 1000), width, height), width, height));
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      // A few milliseconds early is close enough. Otherwise a screen would now and then skip a picture.
      if (now - last > EVERY_MS - 8) draw(now);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      if (width === 0) return;
      draw(performance.now());
      if (seen && !calm.matches) frame = requestAnimationFrame(tick);
    };

    const size = new ResizeObserver(() => {
      // Only its shape matters, so it does not matter either whether the page around it is enlarged.
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return;
      const scale = SIDE / Math.min(box.width, box.height);
      [width, height] = [box.width * scale, box.height * scale];
      element.setAttribute('viewBox', `0 0 ${width} ${height}`);
      start();
    });
    const sight = new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1]!.isIntersecting;
      start();
    });
    size.observe(element);
    sight.observe(element);
    calm.addEventListener('change', start);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      sight.disconnect();
      calm.removeEventListener('change', start);
    };
  }, []);

  return (
    <svg ref={lamp} className={`lava ${className ?? ''}`} aria-hidden="true">
      <path ref={line} />
    </svg>
  );
}
