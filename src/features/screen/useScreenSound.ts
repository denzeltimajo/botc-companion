import { useEffect, useRef } from 'react';
import { jukebox, videos } from '../../audio';
import { storytellerDied } from '../../game/day';
import { scoreFor } from '../../game/music';
import { counted, type PublicScene, type PublicState } from '../../game/publicState';
import { videoOf } from '../../game/youtube';

const nameOf = (state: PublicState, id: string): string => {
  const index = state.seats.findIndex((s) => s.id === id);
  return state.seats[index]?.name.trim() || `Seat ${index + 1}`;
};

const listNames = (names: string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

export function announcement(state: PublicState): string | null {
  const names = listNames(state.news.map((id) => nameOf(state, id)));
  switch (state.scene) {
    case 'night':
      return `Night ${state.cycle}. Everyone, close your eyes.${state.introductions ? ' You will be woken one at a time to see your character.' : ''}`;
    case 'join':
      return 'Characters are ready. Everyone, scan the code in the middle, and tap your name to see yours.';
    case 'wake':
      return 'Good morning. Wake up, everyone.';
    case 'news':
      if (storytellerDied(state.cycle, state.news)) return 'The storyteller died in the night. Find the Demon who killed them.';
      return names ? `${names} died in the night.` : 'Nobody died in the night.';
    case 'execution':
      return names ? `${names} was executed.` : 'Nobody was executed today.';
    case 'question':
      return 'Is it over?';
    case 'ongoing':
      return state.suspense ? 'Not yet. The game goes on.' : 'The game goes on.';
    case 'over':
      return state.win ? `${state.win.team === 'good' ? 'Good' : 'Evil'} wins.` : null;
    default:
      return null;
  }
}

/** Whether the game on the screen is under way. Everything not in here says nothing about that. */
const UNDER_WAY: Partial<Record<PublicScene, boolean>> = {
  night: true,
  card: true,
  wake: true,
  news: true,
  day: true,
  vote: true,
  execution: true,
  question: true,
  ongoing: true,
  lobby: false,
  join: false,
  over: false,
};

/** Whether there is an ending to come. The storyteller may leave a finished game and come back to it, and then nobody has won again. */
export const endingAhead = (before: boolean, { scene, practice }: Pick<PublicState, 'scene' | 'practice'>): boolean => (practice ? before : (UNDER_WAY[scene] ?? before));

/** How long an announcement waits for the sound that opens its scene, in milliseconds. */
const SPEAK_AFTER: Partial<Record<PublicScene, number>> = { wake: 2600, question: 300, ongoing: 900 };

/** Plays the music, the cues and the spoken lines that belong to each change in the public picture. */
export function useScreenSound(state: PublicState | null): void {
  const before = useRef<PublicState | null>(null);
  const ahead = useRef(true);
  const speaking = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const last = before.current;
    before.current = state;
    if (!state) {
      jukebox.play(null);
      videos.play(null, 0);
      return;
    }

    const { track, volume, retry } = state.music;
    // The storyteller's phone says what to play. One that still runs an older version may leave it to the screen.
    const piece = track === 'auto' ? scoreFor(state.scene) : track;
    const link = videoOf(piece) !== null;
    jukebox.play(link ? null : piece, volume);
    videos.play(link ? piece : null, volume, retry);

    const expected = ahead.current;
    ahead.current = endingAhead(ahead.current, state);
    // The first picture after joining is not news.
    if (!last) return;
    if (state.scene !== last.scene) {
      // A line that has not been spoken yet belongs to a scene that is over.
      clearTimeout(speaking.current);
      // Nothing in a tutorial or a practice night is news, and neither is coming back from one.
      if (state.practice || last.practice || last.scene === 'lesson') return;
      if (state.scene === 'over' && !expected) return;
      if (state.scene === 'night' && last.scene !== 'card') jukebox.cue('nightfall');
      else if (state.scene === 'wake') jukebox.cue('wake');
      else if (state.scene === 'news') jukebox.cue(state.news.length > 0 || storytellerDied(state.cycle, state.news) ? 'toll' : 'quiet');
      else if (state.scene === 'vote') jukebox.cue('nominate');
      else if (state.scene === 'execution') jukebox.cue(state.news.length > 0 ? 'toll' : 'quiet');
      else if (state.scene === 'question') jukebox.cue('suspense');
      else if (state.scene === 'ongoing') jukebox.cue('onward');
      else if (state.scene === 'over') jukebox.cue(state.win?.team === 'evil' ? 'evil' : 'good');
      if (state.voice && !(state.scene === 'night' && last.scene === 'card')) {
        const line = announcement(state);
        if (line) speaking.current = setTimeout(() => jukebox.speak(line), SPEAK_AFTER[state.scene] ?? 1400);
      }
    }
    if (state.vote && last.vote && state.vote.stage === 'sweep') {
      if (state.vote.cursor !== last.vote.cursor && state.vote.cursor >= 0) jukebox.cue(state.vote.cursor % 2 === 0 ? 'tick' : 'tock');
      if (counted(state.vote) > counted(last.vote)) jukebox.cue('hand');
    }
    if (state.bell > last.bell) jukebox.cue('bell');
  }, [state]);

  // A finished timer rings even if nothing else changed.
  const { timer } = state ?? {};
  useEffect(() => {
    if (!timer?.running || timer.left <= 0) return;
    const alarm = setTimeout(() => jukebox.cue('bell'), timer.left);
    return () => clearTimeout(alarm);
  }, [timer]);

  useEffect(
    () => () => {
      jukebox.play(null);
      videos.play(null, 0);
    },
    [],
  );
}
