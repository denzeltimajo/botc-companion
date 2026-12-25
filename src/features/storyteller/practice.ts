import { endPractice, startPractice } from '../../app/store';
import { practiceGame } from '../../game/practice';
import { secureRng } from '../../game/random';
import { dayTask } from './DayDock';
import { openStore, stopShowing } from './session';

/** Shuts everything that belongs to one table before another one comes up. */
function clearDesk(): void {
  stopShowing();
  openStore.set(false);
  dayTask.set({ kind: 'idle' });
}

/** A game with invented players on this phone alone. The real table waits, untouched. */
export function enterPractice(): void {
  clearDesk();
  startPractice(practiceGame(secureRng));
}

export function leavePractice(): void {
  clearDesk();
  endPractice();
  // Whatever the real table has on it is for the storyteller to uncover.
  openStore.set(false);
}
