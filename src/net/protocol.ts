import type { PeerOptions } from 'peerjs';
import type { PublicState } from '../game/publicState';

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

export function randomCode(): string {
  const bytes = new Uint32Array(CODE_LENGTH);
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

export interface ScreenInfo {
  /** Browsers only play sound after someone has touched the page. */
  sound: boolean;
  tracks: TrackInfo[];
  /** Width divided by height, so the phone can preview the real layout. */
  aspect: number;
}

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
