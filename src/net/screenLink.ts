import type { PublicState } from '../game/publicState';
import { Line } from './line';
import { peerId, type ScreenInfo, type ToScreen, type ToStoryteller } from './protocol';

export type LinkStatus =
  | 'idle'
  | 'connecting'
  | 'linked'
  /** Was linked, dropped, trying again by itself. */
  | 'retrying'
  /** No screen is showing that code. */
  | 'notfound'
  /** Another storyteller is connected to that screen right now. */
  | 'busy'
  /** Somebody closed the screen. Its code is gone with it. */
  | 'closed'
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
  private latest: PublicState | null = null;
  /** This phone has used this screen before, so a missing screen is probably just reloading. */
  private everLinked = false;
  /** Linked since the app was opened. */
  private linkedNow = false;
  private snapshot: LinkSnapshot = { status: 'idle', code: '', info: null };

  private readonly line = new Line<ToScreen, ToStoryteller>({
    open: () => this.line.send({ t: 'hello', key: this.key }),
    message: (message) => this.receive(message),
    trouble: (trouble, tries) => {
      // A code saved from an earlier evening should not be chased for ever.
      const stale = !this.linkedNow && tries >= 4;
      if (trouble === 'missing' && (!this.everLinked || stale)) {
        this.update({ status: 'notfound' });
        return false;
      }
      const offline = trouble === 'offline' || trouble === 'unsupported';
      this.update({ status: offline && tries > 1 ? 'offline' : this.everLinked ? 'retrying' : 'connecting' });
      return true;
    },
  });

  constructor(private readonly onChange: (snapshot: LinkSnapshot) => void) {}

  connect(code: string, resuming = false): void {
    this.everLinked = resuming;
    this.linkedNow = false;
    this.update({ status: resuming ? 'retrying' : 'connecting', code, info: null });
    this.line.dial(peerId(code));
  }

  disconnect(): void {
    this.line.hangUp({ t: 'bye' });
    this.update({ status: 'idle', code: '', info: null });
  }

  push(state: PublicState): void {
    this.latest = state;
    if (this.snapshot.status === 'linked') this.line.send({ t: 'state', state });
  }

  private update(patch: Partial<LinkSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.onChange(this.snapshot);
  }

  private receive(message: ToStoryteller): void {
    switch (message.t) {
      case 'welcome':
        this.line.confirm();
        this.everLinked = true;
        this.linkedNow = true;
        this.update({ status: 'linked', info: message.info });
        if (this.latest) this.line.send({ t: 'state', state: this.latest });
        break;
      case 'info':
        this.update({ info: message.info });
        break;
      case 'busy':
        this.line.hangUp();
        this.update({ status: 'busy' });
        break;
      case 'bye':
        this.line.hangUp();
        this.update({ status: 'closed', code: '', info: null });
        break;
      case 'pong':
        break;
    }
  }
}
