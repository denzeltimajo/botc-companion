import { useLayoutEffect, type RefObject } from 'react';

/** How far something reaches from the middle of the screen, to the right and down. */
export interface Reach {
  right: number;
  down: number;
}

/** Any smaller, and nobody could read it from a chair. */
const LEAST = 0.3;

/** What it takes to end at the limit. No size will do if that is on the other side of the middle. */
const upTo = (limit: number, reach: number): number => (limit > 0 ? limit / reach : 0);

/**
 * How large whatever stands in the middle of the screen may be, from 0 to 1, if none of it may get into the corner at the bottom
 * right. All of it shrinks towards the middle, until every part ends on the left of the corner or above it.
 */
export function sizeBeside(parts: readonly Reach[], corner: Reach): number {
  const sizes = parts
    .filter(({ right, down }) => right > corner.right && down > corner.down)
    .map(({ right, down }) => Math.max(upTo(corner.right, right), upTo(corner.down, down)));
  return Math.max(LEAST, Math.min(1, ...sizes));
}

/** Every line of text and every picture. */
function partsOf(stage: HTMLElement): Reach[] {
  const room = stage.getBoundingClientRect();
  const boxes = [...stage.querySelectorAll('svg:not(.lava), .qr')].map((picture) => picture.getBoundingClientRect());
  const texts = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (texts.nextNode()) {
    if (texts.currentNode.parentElement!.closest('.sr-only')) continue;
    range.selectNodeContents(texts.currentNode);
    boxes.push(...range.getClientRects());
  }
  return boxes.filter(({ width }) => width > 0).map(({ right, bottom }) => ({ right: right - room.left - room.width / 2, down: bottom - room.top - room.height / 2 }));
}

/** Where the video begins, or would begin, with as much room around it as it has towards the edges of the screen. */
function cornerOf(stage: HTMLElement, video: HTMLElement): Reach {
  const [room, taken] = [stage.getBoundingClientRect(), video.getBoundingClientRect()];
  const gap = room.right - taken.right;
  return { right: taken.left - gap - (room.left + room.width / 2), down: taken.top - gap - (room.top + room.height / 2) };
}

/**
 * Headlines are still on their way when they come up, and it is about where they will stand. So this is found out with a copy
 * that does not move, and that is gone again before anybody could see it. The real words are left alone.
 */
function measure(stage: HTMLElement, video: HTMLElement): number {
  const copy = stage.cloneNode(true) as HTMLElement;
  copy.dataset.still = '';
  stage.after(copy);
  const corner = cornerOf(copy, video);
  let size = 1;
  // Once is enough, unless a line breaks in another place when it is smaller.
  for (let tries = 0; tries < 4; tries++) {
    copy.style.setProperty('--beside', String(size));
    const more = sizeBeside(partsOf(copy), corner);
    if (more === 1) break;
    size = Math.max(LEAST, Math.floor(size * more * 1000) / 1000);
  }
  copy.remove();
  return size;
}

/**
 * Large words stand in the middle of the whole screen, whether there is a video in its corner or not. Only where it would cover
 * some of them do they get smaller, and no more than they have to. That is settled before anybody sees them.
 */
export function useBeside(stage: RefObject<HTMLElement | null>, video: RefObject<HTMLElement | null>, active: boolean, picture: unknown): void {
  useLayoutEffect(() => {
    const [words, corner] = [stage.current, video.current];
    if (!words || !corner) return;
    if (!active) return void words.style.removeProperty('--beside');
    let gone = false;
    const fit = () => {
      if (!gone) words.style.setProperty('--beside', String(measure(words, corner)));
    };
    fit();
    addEventListener('resize', fit);
    void document.fonts.ready.then(fit);
    return () => {
      gone = true;
      removeEventListener('resize', fit);
    };
  }, [stage, video, active, picture]);
}
