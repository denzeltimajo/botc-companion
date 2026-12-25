import { tidyTitle, videoOf } from '../game/youtube';

export interface Answer {
  /** Empty if YouTube did not say. */
  name: string;
  /** There is no such video, or it cannot be played anywhere else. */
  problem: 'missing' | 'closed' | null;
}

const PATIENCE = 5000;

/**
 * Asks YouTube what a video or playlist is called, and whether it can be played here at all. That way the storyteller hears of
 * a problem while choosing the music, and not at nightfall in front of everybody. Without an answer the link is taken as it is.
 */
export async function askYouTube(id: string): Promise<Answer> {
  const { video, list } = videoOf(id)!;
  const page = video ? `https://www.youtube.com/watch?v=${video}` : `https://www.youtube.com/playlist?list=${list}`;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PATIENCE);
  try {
    const answer = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`, { credentials: 'omit', signal: stop.signal });
    if (answer.ok) {
      const { title } = (await answer.json()) as { title?: unknown };
      return { name: typeof title === 'string' ? tidyTitle(title) : '', problem: null };
    }
    if (answer.status === 401 || answer.status === 403) return { name: '', problem: 'closed' };
    if (answer.status === 400 || answer.status === 404) return { name: '', problem: 'missing' };
  } catch {
    // Offline, or too slow. The public screen will find out.
  } finally {
    clearTimeout(timer);
  }
  return { name: '', problem: null };
}
