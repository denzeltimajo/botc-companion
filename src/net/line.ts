import { Peer, type DataConnection } from 'peerjs';
import { PING_MS, SILENCE_MS, isMessage, peerOptions } from './protocol';

export type Trouble =
  /** Nobody is registered under that address. */
  | 'missing'
  /** No internet, or the signalling server is down. */
  | 'offline'
  /** The other side stopped answering, or never started. */
  | 'silent'
  | 'unsupported';

/**
 * How long to wait for an answer, try by try. Getting through takes about a second, but once in a while a browser never
 * answers one of several calls that arrive together. Trying again soon fixes that. Later tries leave slow networks more time.
 */
const PATIENCE_MS = [4000, 8000, 12000];

interface Handlers<In> {
  /** The channel is open. Time to say hello. */
  open: () => void;
  message: (message: In) => void;
  /** Dropped, or never got through. Return true to have it dial again. `tries` counts attempts since the last answer. */
  trouble: (trouble: Trouble, tries: number) => boolean;
}

/**
 * A line to another device. The signalling server only introduces the two, and from then on they talk directly.
 * Dials again by itself after a drop, a locked phone or a reload on the other side.
 */
export class Line<Out extends { t: string }, In extends { t: string }> {
  private peer: Peer | null = null;
  private link: DataConnection | null = null;
  private address = '';
  private lastHeard = 0;
  private tries = 0;
  private answered = false;
  private waitingToRedial = false;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly on: Handlers<In>) {
    document.addEventListener('visibilitychange', this.wake);
  }

  dial(address: string): void {
    this.address = address;
    this.tries = 0;
    this.call();
  }

  /** Call when the other side has answered. From here on, silence means the line is dead. */
  confirm(): void {
    clearTimeout(this.retry);
    clearInterval(this.heartbeat);
    this.tries = 0;
    this.answered = true;
    this.heartbeat = setInterval(() => {
      if (Date.now() - this.lastHeard > SILENCE_MS) this.fail('silent');
      else this.ping();
    }, PING_MS);
  }

  /** Ends the call and stops trying. A last word is given a moment to leave. */
  hangUp(goodbye?: Out): void {
    this.address = '';
    if (!goodbye) {
      this.reset();
      return;
    }
    this.send(goodbye);
    const { peer } = this;
    this.peer = null;
    this.reset();
    setTimeout(() => peer?.destroy(), 300);
  }

  /** For good: also stops listening for the phone being unlocked. */
  destroy(goodbye?: Out): void {
    document.removeEventListener('visibilitychange', this.wake);
    this.hangUp(goodbye);
  }

  send(message: Out): void {
    if (this.link?.open) void this.link.send(message);
  }

  /** Tries straight away instead of waiting for the next attempt. */
  redial(): void {
    if (!this.address || this.answered) return;
    this.tries = 0;
    this.call();
  }

  private ping(): void {
    if (this.link?.open) void this.link.send({ t: 'ping' });
  }

  private reset(): void {
    clearTimeout(this.retry);
    clearInterval(this.heartbeat);
    this.answered = false;
    this.waitingToRedial = false;
    this.link = null;
    this.peer?.destroy();
    this.peer = null;
  }

  private call(): void {
    this.reset();
    const peer = new Peer(peerOptions());
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer) return;
      const link = peer.connect(this.address, { reliable: true, serialization: 'json' });
      this.link = link;
      link.on('open', () => {
        if (this.link === link) this.on.open();
      });
      link.on('data', (data) => {
        if (this.link !== link || !isMessage(data)) return;
        this.lastHeard = Date.now();
        this.on.message(data as In);
      });
      link.on('close', () => {
        if (this.link === link) this.fail('silent');
      });
      link.on('error', () => {
        if (this.link === link) this.fail('silent');
      });
      // A connection that never opens gives no error of its own.
      this.retry = setTimeout(() => {
        if (this.link === link && !this.answered) this.fail('silent');
      }, PATIENCE_MS[Math.min(this.tries, PATIENCE_MS.length - 1)]);
    });
    peer.on('error', (error) => {
      if (this.peer !== peer) return;
      // The two devices no longer need the signalling server once they are talking.
      if (this.answered && this.link?.open) return;
      this.fail(error.type === 'peer-unavailable' ? 'missing' : error.type === 'browser-incompatible' ? 'unsupported' : 'offline');
    });
  }

  private fail(trouble: Trouble): void {
    this.reset();
    if (!this.on.trouble(trouble, this.tries)) return;
    const wait = Math.min(700 * 2 ** this.tries, 8000);
    this.tries++;
    this.waitingToRedial = true;
    this.retry = setTimeout(() => this.call(), wait);
  }

  /** Phones pause everything while locked, so check the line as soon as someone is back. */
  private readonly wake = (): void => {
    if (document.visibilityState !== 'visible' || !this.address) return;
    if (this.waitingToRedial) {
      this.redial();
      return;
    }
    if (!this.answered) return;
    const asked = Date.now();
    this.ping();
    setTimeout(() => {
      if (this.answered && this.lastHeard < asked) {
        this.tries = 0;
        this.fail('silent');
      }
    }, 2500);
  };
}
