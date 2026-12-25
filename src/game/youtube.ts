/**
 * Links to YouTube, as they are kept and sent to the public screen: `youtube:<video>`, `youtube:<video>:<second it starts at>`
 * or `youtube:list:<playlist>`. Nothing but the two ids and the number ever gets through, whatever was pasted.
 */
const PREFIX = 'youtube:';

export interface Video {
  /** One of the two is null. */
  video: string | null;
  list: string | null;
  /** In seconds. */
  start: number;
}

/** `videoseries` stands for a playlist in some links, and is exactly as long as an id. */
const isVideoId = (text: string | null | undefined): text is string => /^[\w-]{11}$/.test(text ?? '') && text !== 'videoseries';
const isListId = (text: string | null | undefined): text is string => /^[\w-]{12,64}$/.test(text ?? '');

/** `90`, `90s`, `1m30s` or `1h2m3s`. */
function seconds(text: string | null): number {
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(text ?? '');
  if (!parts) return 0;
  const [, h = 0, m = 0, s = 0] = parts.map(Number).map((n) => n || 0);
  return Math.min(h * 3600 + m * 60 + s, 86400);
}

/** Finds the video or the playlist in whatever was pasted: a link, or a message with one in it. Null if there is none. */
export function readLink(text: string): string | null {
  const found = /(?:^|[^\w.-])((?:https?:\/\/)?(?:(?:www|m|music)\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/[^\s"'<>]+)/i.exec(text);
  if (!found) return null;
  let url: URL;
  try {
    url = new URL(/^https?:/i.test(found[1]!) ? found[1]! : `https://${found[1]}`);
  } catch {
    return null;
  }
  const path = url.pathname.split('/').filter(Boolean);
  const short = url.hostname.toLowerCase().endsWith('youtu.be');
  const video = short ? path[0] : (url.searchParams.get('v') ?? (['shorts', 'live', 'embed', 'v', 'watch'].includes(path[0] ?? '') ? path[1] : null));
  if (isVideoId(video)) {
    const start = seconds(url.searchParams.get('t') ?? url.searchParams.get('start') ?? (/^#t=(.+)$/.exec(url.hash)?.[1] || null));
    return `${PREFIX}${video}${start > 0 ? `:${start}` : ''}`;
  }
  const list = url.searchParams.get('list');
  return isListId(list) ? `${PREFIX}list:${list}` : null;
}

/** The name of a video as it fits in here: without the little pictures, and not endless. */
export const tidyTitle = (title: string): string =>
  title
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u{FE0F}\u{200D}\u{20E3}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90)
    .trim();

/** What to play. Null for a piece of music that is no link. */
export function videoOf(track: string | null): Video | null {
  if (!track?.startsWith(PREFIX)) return null;
  const [first, second] = track.slice(PREFIX.length).split(':');
  if (first === 'list') return isListId(second) ? { video: null, list: second, start: 0 } : null;
  return isVideoId(first) ? { video: first, list: null, start: seconds(second ?? null) } : null;
}
