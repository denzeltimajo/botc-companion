import type { PeerOptions } from 'peerjs';
import type { PlayerView } from '../game/claims';
import type { PublicState } from '../game/publicState';
import type { RoleId } from '../game/types';

/**
 * The public screen registers with a signalling server under a short code. The storyteller's phone looks that code up,
 * and from then on the two devices talk directly over a WebRTC data channel. The signalling server only introduces them.
 */

/** Letters and digits that cannot be mistaken for each other across a room. No vowels, so no accidental words. */
export const CODE_ALPHABET = 'CDFGHJKLMNPQRTVWXY34679';
export const CODE_LENGTH = 4;

export const peerId = (code: string): string => `belfry-screen-${code}`;

export const cleanCode = (text: string): string =>
  [...text.toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join('').slice(0, CODE_LENGTH);

export function randomCode(length = CODE_LENGTH): string {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

/** A piece of music the screen can play. Files are added on the screen itself. */
export interface TrackInfo {
  id: string;
  name: string;
  custom: boolean;
}

export type ToScreen =
  | { t: 'hello'; key: string }
  | { t: 'state'; state: PublicState }
  | { t: 'ping' }
  | { t: 'bye' };

export type ToStoryteller =
  | { t: 'welcome'; info: ScreenInfo }
  | { t: 'info'; info: ScreenInfo }
  | { t: 'pong' }
  /** Another storyteller is already in charge of this screen. */
  | { t: 'busy' }
  | { t: 'bye' };

export type VideoProblem =
  /** The browser wants somebody to tap the video first. */
  | 'tap'
  /** Deleted, private, or never there. */
  | 'missing'
  /** Its owner only lets it play on YouTube itself. */
  | 'forbidden'
  /** The screen cannot reach YouTube. */
  | 'offline'
  /** The player gave up for another reason. */
  | 'broken';

/** How the screen is getting on with a link to YouTube. */
export interface VideoInfo {
  /** As in the list of music, see `game/youtube`. */
  id: string;
  /** Null until YouTube has said so. */
  title: string | null;
  problem: VideoProblem | null;
}

export interface ScreenInfo {
  /** Browsers only play sound after someone has touched the page. */
  sound: boolean;
  tracks: TrackInfo[];
  /** The links it has tried so far. Missing on a screen that runs an older version and cannot play any. */
  videos?: VideoInfo[];
  /** Width divided by height, so the phone can preview the real layout. */
  aspect: number;
  /** How many characters it can draw. Missing on a screen that runs an older version, which only knows Trouble Brewing. */
  characters?: number;
  /** Which tutorial slides it has. Missing on a screen that runs an older version, with other ones. */
  slides?: number;
}

/**
 * Players' phones dial the storyteller's phone the same way. Its code is only ever scanned, never typed,
 * so it is long enough that nobody can guess it.
 */
export const TABLE_CODE_LENGTH = 10;
export const tableId = (code: string): string => `belfry-table-${code}`;
export const isTableCode = (code: string): boolean => code.length === TABLE_CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));

/** Raised when phones with the old and the new app could no longer understand each other. */
export const TABLE_VERSION = 2;

export type FromPlayer =
  | { t: 'hello'; v: number; device: string }
  /** This is me. */
  | { t: 'pick'; seat: string }
  /** No, it is not. */
  | { t: 'drop' }
  /** Show me my character. */
  | { t: 'look' }
  /** It is on my screen. */
  | { t: 'seen'; role: RoleId }
  | { t: 'ping' }
  | { t: 'bye' };

export type ToPlayer =
  | { t: 'view'; view: PlayerView }
  | { t: 'character'; role: RoleId }
  /** Somebody was faster, or looking again is switched off. */
  | { t: 'refused' }
  /** One of the two is running an older version of the app. */
  | { t: 'outdated' }
  | { t: 'pong' };

export const PING_MS = 3000;
export const SILENCE_MS = 10000;

/** Uses the public PeerJS server unless a build points it somewhere else. */
export function peerOptions(): PeerOptions {
  const env = import.meta.env;
  if (!env.VITE_PEER_HOST) return {};
  return {
    host: env.VITE_PEER_HOST,
    port: Number(env.VITE_PEER_PORT ?? 443),
    path: env.VITE_PEER_PATH ?? '/',
    secure: env.VITE_PEER_SECURE !== 'false',
  };
}

export const isMessage = (data: unknown): data is { t: string } =>
  typeof data === 'object' && data !== null && typeof (data as { t?: unknown }).t === 'string';
