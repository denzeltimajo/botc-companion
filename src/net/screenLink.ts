import { Peer, type DataConnection } from 'peerjs';
import type { PublicState } from '../game/publicState';
import { PING_MS, SILENCE_MS, isMessage, peerId, peerOptions, type ScreenInfo, type ToScreen, type ToStoryteller } from './protocol';

export type LinkStatus =
  | 'idle'
  | 'connecting'
  | 'linked'
  /** Was linked, dropped, trying again by itself. */
  | 'retrying'
  /** No screen is showing that code. */
  | 'notfound'
  /** The screen already belongs to another storyteller. */
  | 'busy'
  /** Cannot reach the signalling server. */
  | 'offline';

export interface LinkSnapshot {
  status: LinkStatus;
  code: string;
  info: ScreenInfo | null;
}

const KEY = 'belfry.key';

/** Identifies this phone to the screen, so it can rejoin after a lock or reload and nobody else can take over. */
function deviceKey(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;
    const key = crypto.randomUUID();
    localStorage.setItem(KEY, key);
    return key;
  } catch {
    return crypto.randomUUID();
  }
}

/** The storyteller's side of the link. Sends the whole public picture every time, so a missed message never matters. */
export class ScreenLink {
  private readonly key = deviceKey();
  private peer: Peer | null = null;
  private link: DataConnection | null = null;
  private latest: PublicState | null = null;
  private lastHeard = 0;
  private attempts = 0;
  /** This phone has used this screen before, so a missing screen is probably just reloading. */
  private everLinked = false;
  /** Linked since the app was opened. */
  private linkedNow = false;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  private snapshot: LinkSnapshot = { status: 'idle', code: '', info: null };

  constructor(private readonly onChange: (snapshot: LinkSnapshot) => void) {
    document.addEventListener('visibilitychange', () => {
      // Phones pause everything while locked. Check the link as soon as the storyteller is back.
      if (document.visibilityState === 'visible' && this.snapshot.code) this.checkNow();
    });
  }

  connect(code: string, resuming = false): void {
    this.reset();
    this.everLinked = resuming;
    this.linkedNow = false;
    this.attempts = 0;
    this.update({ status: resuming ? 'retrying' : 'connecting', code, info: null });
    this.dial();
  }

  disconnect(): void {
    this.send({ t: 'bye' });
    const { peer } = this;
    this.peer = null;
    this.reset();
    // Give the goodbye a moment to leave before closing the connection.
    setTimeout(() => peer?.destroy(), 300);
    this.update({ status: 'idle', code: '', info: null });
  }

  push(state: PublicState): void {
    this.latest = state;
    if (this.snapshot.status === 'linked') this.send({ t: 'state', state });
  }

  private update(patch: Partial<LinkSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.onChange(this.snapshot);
  }

  private reset(): void {
    clearTimeout(this.retry);
    clearInterval(this.heartbeat);
    this.link = null;
    this.peer?.destroy();
    this.peer = null;
  }

  private dial(): void {
    this.reset();
    const { code } = this.snapshot;
    if (!code) return;
    const peer = new Peer(peerOptions());
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer) return;
      const link = peer.connect(peerId(code), { reliable: true, serialization: 'json' });
      this.link = link;
      link.on('open', () => this.send({ t: 'hello', key: this.key }));
      link.on('data', (data) => {
        if (this.link === link && isMessage(data)) this.receive(data as ToStoryteller);
      });
      link.on('close', () => {
        if (this.link === link) this.tryAgain();
      });
      link.on('error', () => {
        if (this.link === link) this.tryAgain();
      });
      // A connection that never opens gives no error of its own.
      this.retry = setTimeout(() => {
        if (this.link === link && this.snapshot.status !== 'linked') this.tryAgain();
      }, 12000);
    });
    peer.on('error', (error) => {
      if (this.peer !== peer) return;
      // A code saved from an earlier evening should not be chased for ever.
      const stale = !this.linkedNow && this.attempts >= 4;
      if (error.type === 'peer-unavailable' && (!this.everLinked || stale)) {
        this.reset();
        this.update({ status: 'notfound' });
        return;
      }
      if (this.snapshot.status === 'linked' && this.link?.open) return;
      this.tryAgain(error.type !== 'peer-unavailable');
    });
  }

  private receive(message: ToStoryteller): void {
    this.lastHeard = Date.now();
    switch (message.t) {
      case 'welcome':
        clearTimeout(this.retry);
        this.attempts = 0;
        this.everLinked = true;
        this.linkedNow = true;
        this.update({ status: 'linked', info: message.info });
        if (this.latest) this.send({ t: 'state', state: this.latest });
        clearInterval(this.heartbeat);
        this.heartbeat = setInterval(() => {
          if (Date.now() - this.lastHeard > SILENCE_MS) this.tryAgain();
          else this.send({ t: 'ping' });
        }, PING_MS);
        break;
      case 'info':
        this.update({ info: message.info });
        break;
      case 'busy':
        this.reset();
        this.update({ status: 'busy' });
        break;
      case 'bye':
        this.reset();
        this.update({ status: 'notfound' });
        break;
      case 'pong':
        break;
    }
  }

  private tryAgain(offline = false): void {
    this.reset();
    this.update({ status: offline && this.attempts > 1 ? 'offline' : this.everLinked ? 'retrying' : 'connecting' });
    const wait = Math.min(700 * 2 ** this.attempts, 8000);
    this.attempts++;
    this.retry = setTimeout(() => this.dial(), wait);
  }

  private checkNow(): void {
    const { status } = this.snapshot;
    if (status === 'linked') {
      const sentAt = Date.now();
      this.send({ t: 'ping' });
      setTimeout(() => {
        if (this.snapshot.status === 'linked' && this.lastHeard < sentAt) {
          this.attempts = 0;
          this.tryAgain();
        }
      }, 2500);
    } else if (status === 'retrying' || status === 'offline') {
      this.attempts = 0;
      this.dial();
    }
  }

  private send(message: ToScreen): void {
    if (this.link?.open) void this.link.send(message);
  }
}
