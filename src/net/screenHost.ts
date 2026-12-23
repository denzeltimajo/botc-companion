import { Peer, type DataConnection } from 'peerjs';
import type { PublicState } from '../game/publicState';
import {
  SILENCE_MS,
  isMessage,
  peerId,
  peerOptions,
  randomCode,
  type ScreenInfo,
  type ToScreen,
  type ToStoryteller,
} from './protocol';

export type HostStatus =
  /** Reaching the signalling server. */
  | 'starting'
  /** Showing the code, nobody has joined. */
  | 'waiting'
  | 'linked'
  /** The storyteller was here and dropped out. Keeps the last picture up. */
  | 'lost'
  /** No internet, or the signalling server is down. Keeps retrying. */
  | 'offline'
  | 'unsupported';

export interface HostSnapshot {
  status: HostStatus;
  code: string;
  state: PublicState | null;
}

const STORE = 'belfry.screen';

interface Saved {
  code: string;
  /** Lets this tab reclaim its code after a reload. */
  token: string;
  /** The storyteller this screen belongs to. */
  owner: string | null;
}

const fresh = (): Saved => ({ code: randomCode(), token: crypto.randomUUID(), owner: null });

function load(): Saved {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as Saved | null;
    if (saved?.code && saved.token) return saved;
  } catch {
    // Storage blocked or corrupted: start over.
  }
  return fresh();
}

/** The public screen's side of the link. */
export class ScreenHost {
  private saved = load();
  private peer: Peer | null = null;
  private link: DataConnection | null = null;
  private lastHeard = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private watchdog: ReturnType<typeof setInterval> | undefined;
  private attempts = 0;
  private stopped = false;
  private snapshot: HostSnapshot = { status: 'starting', code: this.saved.code, state: null };

  constructor(
    private readonly onChange: (snapshot: HostSnapshot) => void,
    private info: ScreenInfo,
  ) {}

  start(): void {
    this.stopped = false;
    this.open();
    this.watchdog = setInterval(() => {
      if (this.link && Date.now() - this.lastHeard > SILENCE_MS) this.dropLink();
    }, 2000);
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.retry);
    clearInterval(this.watchdog);
    this.send({ t: 'bye' });
    this.peer?.destroy();
    this.peer = null;
    this.link = null;
  }

  /** Forgets the storyteller and shows a new code. */
  renew(): void {
    this.send({ t: 'bye' });
    this.saved = fresh();
    this.link = null;
    this.update({ status: 'starting', code: this.saved.code, state: null });
    this.open();
  }

  setInfo(info: ScreenInfo): void {
    this.info = info;
    this.send({ t: 'info', info });
  }

  private update(patch: Partial<HostSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.onChange(this.snapshot);
  }

  private save(): void {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(this.saved));
    } catch {
      // Private browsing: the code simply will not survive a reload.
    }
  }

  private open(): void {
    clearTimeout(this.retry);
    this.peer?.destroy();
    this.save();
    const peer = new Peer(peerId(this.saved.code), { ...peerOptions(), token: this.saved.token });
    this.peer = peer;

    peer.on('open', () => {
      this.attempts = 0;
      if (!this.link) this.update({ status: this.snapshot.state ? 'lost' : 'waiting' });
    });
    peer.on('connection', (link) => this.greet(link));
    peer.on('disconnected', () => {
      // Lost the signalling server only. A storyteller who is already linked stays linked.
      if (this.peer === peer) this.reopenSoon();
    });
    peer.on('error', (error) => {
      if (this.peer !== peer) return;
      if (error.type === 'browser-incompatible') {
        this.update({ status: 'unsupported' });
        return;
      }
      if (error.type === 'unavailable-id') {
        // After a reload the server may still hold our code for a moment. Otherwise someone else has it.
        if (this.attempts >= 3 || !this.saved.owner) this.saved = fresh();
        this.update({ code: this.saved.code });
      }
      this.reopenSoon();
    });
  }

  private reopenSoon(): void {
    if (this.stopped) return;
    if (!this.link) this.update({ status: this.snapshot.state ? 'lost' : this.attempts > 1 ? 'offline' : 'starting' });
    clearTimeout(this.retry);
    const wait = Math.min(1000 * 2 ** this.attempts, 10000);
    this.attempts++;
    this.retry = setTimeout(() => {
      const peer = this.peer;
      if (peer && peer.disconnected && !peer.destroyed) peer.reconnect();
      else if (!this.link) this.open();
    }, wait);
  }

  private greet(link: DataConnection): void {
    link.on('data', (data) => {
      if (!isMessage(data)) return;
      const message = data as ToScreen;
      if (message.t === 'hello') {
        this.adopt(link, message.key);
        return;
      }
      if (link !== this.link) return;
      this.lastHeard = Date.now();
      if (message.t === 'state') this.update({ status: 'linked', state: message.state });
      else if (message.t === 'ping') this.send({ t: 'pong' });
      else if (message.t === 'bye') {
        this.saved.owner = null;
        this.save();
        this.link = null;
        this.update({ status: 'waiting', state: null });
      }
    });
    link.on('close', () => {
      if (link === this.link) this.dropLink();
    });
    link.on('error', () => {
      if (link === this.link) this.dropLink();
    });
  }

  private adopt(link: DataConnection, key: string): void {
    if (this.saved.owner && this.saved.owner !== key) {
      const busy: ToStoryteller = { t: 'busy' };
      void link.send(busy);
      setTimeout(() => link.close(), 1000);
      return;
    }
    const previous = this.link;
    this.saved.owner = key;
    this.save();
    this.link = link;
    this.lastHeard = Date.now();
    if (previous && previous !== link) previous.close();
    this.send({ t: 'welcome', info: this.info });
    this.update({ status: 'linked' });
  }

  private dropLink(): void {
    const link = this.link;
    this.link = null;
    link?.close();
    this.update({ status: this.snapshot.state ? 'lost' : 'waiting' });
    if (this.peer?.destroyed) this.reopenSoon();
  }

  private send(message: ToStoryteller): void {
    if (this.link?.open) void this.link.send(message);
  }
}
