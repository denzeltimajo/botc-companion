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

/** Trouble shorter than this is nobody's business. The picture stays as it is, so nothing on it flickers. */
const CALM_MS = 8000;

/** Only outlives a reload. Closing the screen ends the session, and the next one gets a new code. */
interface Saved {
  code: string;
  /** Lets this tab reclaim its code after a reload. */
  token: string;
  /** A storyteller was here, and will look for the same code again. */
  used: boolean;
}

const fresh = (): Saved => ({ code: randomCode(), token: crypto.randomUUID(), used: false });

function load(): Saved {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as Saved | null;
    if (saved?.code && saved.token) return { ...saved, used: saved.used === true };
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
  /** The phone on the other end of the link. */
  private owner: string | null = null;
  private lastHeard = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private watchdog: ReturnType<typeof setInterval> | undefined;
  private tries = 0;
  private stopped = false;
  private worry: { status: HostStatus; timer: ReturnType<typeof setTimeout> } | null = null;
  private snapshot: HostSnapshot = { status: 'starting', code: this.saved.code, state: null };

  constructor(
    private readonly onChange: (snapshot: HostSnapshot) => void,
    private info: ScreenInfo,
  ) {}

  start(): void {
    this.stopped = false;
    this.register();
    this.watchdog = setInterval(() => {
      if (this.link && Date.now() - this.lastHeard > SILENCE_MS) this.dropLink();
    }, 2000);
  }

  /** The screen is closed. Nothing of this session is kept, and the storyteller is told. */
  stop(): void {
    this.stopped = true;
    clearTimeout(this.retry);
    clearInterval(this.watchdog);
    this.calm();
    try {
      sessionStorage.removeItem(STORE);
    } catch {
      // Nothing was saved either, then.
    }
    this.send({ t: 'bye' });
    const { peer } = this;
    this.peer = null;
    this.link = null;
    // Give the goodbye a moment to leave.
    setTimeout(() => peer?.destroy(), 300);
  }

  /** Forgets the storyteller and shows a new code. */
  renew(): void {
    this.send({ t: 'bye' });
    this.saved = fresh();
    this.link = null;
    this.tries = 0;
    this.calm();
    this.update({ status: 'starting', code: this.saved.code, state: null });
    this.register();
  }

  setInfo(info: ScreenInfo): void {
    this.info = info;
    this.send({ t: 'info', info });
  }

  private update(patch: Partial<HostSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.onChange(this.snapshot);
  }

  private calm(): void {
    clearTimeout(this.worry?.timer);
    this.worry = null;
  }

  /** Good news shows at once, bad news only if it lasts. */
  private report(status: HostStatus): void {
    if (status === 'linked' || status === 'waiting') {
      this.calm();
      if (this.snapshot.status !== status) this.update({ status });
      return;
    }
    if (this.snapshot.status === status || this.worry?.status === status) return;
    this.calm();
    const timer = setTimeout(() => {
      this.worry = null;
      this.update({ status });
    }, CALM_MS);
    this.worry = { status, timer };
  }

  private save(): void {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(this.saved));
    } catch {
      // Private browsing: the code simply will not survive a reload.
    }
  }

  private register(): void {
    clearTimeout(this.retry);
    // Let go of the old registration first. Otherwise its goodbye would look like trouble with the new one.
    const old = this.peer;
    this.peer = null;
    old?.destroy();
    this.save();
    const peer = new Peer(peerId(this.saved.code), { ...peerOptions(), token: this.saved.token });
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer) return;
      clearTimeout(this.retry);
      this.tries = 0;
      if (!this.link) this.report(this.snapshot.state ? 'lost' : 'waiting');
    });
    peer.on('connection', (link) => this.greet(link));
    peer.on('disconnected', () => {
      // Lost the signalling server only. A storyteller who is already linked stays linked.
      if (this.peer === peer) this.again();
    });
    peer.on('error', (error) => {
      if (this.peer !== peer) return;
      if (error.type === 'browser-incompatible') {
        this.calm();
        this.update({ status: 'unsupported' });
        return;
      }
      // Somebody else has this code. Right after a reload it may still be our own, and that is worth a few more tries.
      if (error.type === 'unavailable-id' && (this.tries >= 3 || !this.saved.used)) {
        this.saved = fresh();
        this.update({ code: this.saved.code });
      }
      this.again();
    });
  }

  private again(): void {
    if (this.stopped) return;
    if (!this.link) this.report(this.snapshot.state ? 'lost' : 'offline');
    clearTimeout(this.retry);
    const wait = Math.min(1000 * 2 ** this.tries, 10000);
    this.tries++;
    this.retry = setTimeout(() => {
      const { peer } = this;
      if (peer && !peer.destroyed) {
        // A registration that is up, or on its way, is left alone.
        if (peer.disconnected) peer.reconnect();
      } else this.register();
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
      if (message.t === 'state') {
        this.calm();
        this.update({ status: 'linked', state: message.state });
      }
      else if (message.t === 'ping') this.send({ t: 'pong' });
      else if (message.t === 'bye') {
        this.saved.used = false;
        this.save();
        this.link = null;
        this.calm();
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
    // In use only while the other phone is really there, not because it was once.
    if (this.link && this.link !== link && this.owner !== key && Date.now() - this.lastHeard < SILENCE_MS) {
      const busy: ToStoryteller = { t: 'busy' };
      void link.send(busy);
      setTimeout(() => link.close(), 1000);
      return;
    }
    const previous = this.link;
    this.owner = key;
    this.link = link;
    this.lastHeard = Date.now();
    this.saved.used = true;
    this.save();
    if (previous && previous !== link) previous.close();
    this.send({ t: 'welcome', info: this.info });
    this.report('linked');
  }

  private dropLink(): void {
    const link = this.link;
    this.link = null;
    link?.close();
    this.report(this.snapshot.state ? 'lost' : 'waiting');
    if (this.peer?.destroyed) this.again();
  }

  private send(message: ToStoryteller): void {
    if (this.link?.open) void this.link.send(message);
  }
}
