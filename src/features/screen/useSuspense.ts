import { useEffect, useState } from 'react';
import type { PublicState } from '../../game/publicState';

/** How long the question stays up. The heartbeat that goes with it lasts as long. */
export const SUSPENSE_MS = 3200;

/**
 * An execution may just have decided the game. If the storyteller wants it, the big screen asks whether it is over before
 * saying so, and it asks the same way whatever comes next: good wins, evil wins, or nobody yet. While it asks, it only
 * knows what it knew before, so nothing about the answer can slip through. Returns the picture to ask with, or null when
 * there is nothing to ask.
 */
export function questionBefore(last: PublicState | null, next: PublicState | null, asking: PublicState | null): PublicState | null {
  if (!last || !next?.suspense || (next.scene !== 'over' && next.scene !== 'ongoing')) return null;
  // The same answer again with some detail changed: go on asking, or stay with the answer.
  if (last.scene === next.scene) return asking;
  return last.scene === 'execution' ? { ...last, scene: 'question' } : null;
}

/** The picture to show right now: what the storyteller's phone has sent, held back for a moment when it is an answer. */
export function useSuspense(state: PublicState | null): PublicState | null {
  const [last, setLast] = useState(state);
  const [question, setQuestion] = useState<PublicState | null>(null);
  // Decided while rendering, not afterwards, so the answer is never on screen even for a single frame.
  let asking = question;
  if (state !== last) {
    asking = questionBefore(last, state, question);
    setLast(state);
    setQuestion(asking);
  }

  useEffect(() => {
    if (!question) return;
    const timer = setTimeout(() => setQuestion(null), SUSPENSE_MS);
    return () => clearTimeout(timer);
  }, [question]);

  return asking ?? state;
}
