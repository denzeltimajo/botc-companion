import { useEffect, useRef } from 'react';
import { jukebox } from '../../audio';
import type { PublicScene, PublicState } from '../../game/publicState';

/** Music for each moment when the storyteller lets it follow the game. Null is silence. */
const SCORE: Partial<Record<PublicScene, string | null>> = {
  lobby: 'day',
  join: 'day',
  night: 'night',
  card: 'night',
  wake: 'dawn',
  news: 'dawn',
  day: 'day',
  vote: 'vote',
  execution: null,
  over: 'finale',
};

const nameOf = (state: PublicState, id: string): string => {
  const index = state.seats.findIndex((s) => s.id === id);
  return state.seats[index]?.name.trim() || `Seat ${index + 1}`;
};

const listNames = (names: string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

function announcement(state: PublicState): string | null {
  const names = listNames(state.news.map((id) => nameOf(state, id)));
  switch (state.scene) {
    case 'night':
      return `Night ${state.cycle}. Everyone, close your eyes.${state.introductions ? ' You will be woken one at a time to see your character.' : ''}`;
    case 'join':
      return 'Characters are ready. Scan the code and tap your name to see yours.';
    case 'wake':
      return 'Good morning. Wake up, everyone.';
    case 'news':
      return names ? `${names} died in the night.` : 'Nobody died in the night.';
    case 'execution':
      return names ? `${names} was executed.` : 'Nobody was executed today.';
    case 'over':
      return state.win ? `${state.win.team === 'good' ? 'Good' : 'Evil'} wins.` : null;
    default:
      return null;
  }
}

/** Plays the score, the cues and the spoken lines that belong to each change in the public picture. */
export function useScreenSound(state: PublicState | null): void {
  const before = useRef<PublicState | null>(null);
  const following = useRef<string | null>('day');

  useEffect(() => {
    const last = before.current;
    before.current = state;
    if (!state) {
      jukebox.play(null);
      return;
    }

    jukebox.setVolume(state.music.volume);
    if (state.scene in SCORE) following.current = SCORE[state.scene] ?? null;
    jukebox.play(state.music.track === 'auto' ? following.current : state.music.track);

    // The first picture after joining is not news.
    if (!last) return;
    if (state.scene !== last.scene) {
      if (state.scene === 'night' && last.scene !== 'card') jukebox.cue('nightfall');
      else if (state.scene === 'wake') jukebox.cue('wake');
      else if (state.scene === 'news') jukebox.cue(state.news.length > 0 ? 'toll' : 'quiet');
      else if (state.scene === 'vote') jukebox.cue('nominate');
      else if (state.scene === 'execution') jukebox.cue(state.news.length > 0 ? 'toll' : 'quiet');
      else if (state.scene === 'over') jukebox.cue(state.win?.team === 'evil' ? 'evil' : 'good');
      if (state.voice && !(state.scene === 'night' && last.scene === 'card')) {
        const line = announcement(state);
        if (line) setTimeout(() => jukebox.speak(line), state.scene === 'wake' ? 2600 : 1400);
      }
    }
    if (state.vote && last.vote && state.vote.stage === 'sweep') {
      if (state.vote.cursor !== last.vote.cursor && state.vote.cursor >= 0) jukebox.cue(state.vote.cursor % 2 === 0 ? 'tick' : 'tock');
      if (state.vote.votes.length > last.vote.votes.length) jukebox.cue('hand');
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

  useEffect(() => () => jukebox.play(null), []);
}
