import type { PlayerView } from '../game/claims';
import type { RoleId } from '../game/types';
import { Line } from './line';
import { TABLE_VERSION, isTableCode, tableId, type FromPlayer, type ToPlayer } from './protocol';

export type JoinStatus =
  | 'connecting'
  | 'joined'
  /** Not getting through. Keeps trying. */
  | 'lost'
  | 'unsupported'
  /** The page is older or newer than the storyteller's. */
  | 'outdated'
  /** Not a link this app made. */
  | 'broken';

export interface JoinSnapshot {
  status: JoinStatus;
  /** The table as last heard. Stays up while the line is down, so the guide keeps working. */
  view: PlayerView | null;
  /** Your character, only while it is on screen. It is never saved. */
  role: RoleId | null;
  /** They had not seen it before: straight after scanning, or after a new deal. */
  first: boolean;
  /** The storyteller's phone has been asked for it. */
  asking: boolean;
  /** Why the last request came to nothing. */
  problem: 'taken' | 'closed' | 'unreachable' | null;
}

const STORE = 'belfry.me';

interface Saved {
  /** Recognizes this phone after a reload. Only the storyteller's phone ever gets to see it. */
  device: string;
  code: string;
  name: string | null;
  guide: string;
}

function load(): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Saved | null;
    return saved && typeof saved.device === 'string' ? saved : null;
  } catch {
    return null;
  }
}

/** A player's side of the table. Asks, and shows what it is told. All decisions are made on the storyteller's phone. */
export class PlayerLink {
  private saved: Saved;
  private wantsToLook = false;
  private patience: ReturnType<typeof setTimeout> | undefined;
  private snapshot: JoinSnapshot;

  private readonly line = new Line<FromPlayer, ToPlayer>({
    open: () => this.line.send({ t: 'hello', v: TABLE_VERSION, device: this.saved.device }),
    message: (message) => this.receive(message),
    trouble: (trouble, tries) => {
      if (trouble === 'unsupported') {
        this.update({ status: 'unsupported' });
        return false;
      }
      // One failed attempt is normal while phones wake up. Do not worry anybody over it.
      this.update({ status: tries > 0 || trouble === 'missing' ? 'lost' : 'connecting' });
      return true;
    },
  });

  constructor(
    private readonly code: string,
    private readonly onChange: (snapshot: JoinSnapshot) => void,
  ) {
    const before = load();
    this.saved = before?.code === code ? before : { device: before?.device ?? crypto.randomUUID(), code, name: null, guide: '' };
    this.snapshot = { status: 'connecting', view: this.remembered(), role: null, first: false, asking: false, problem: null };
  }

  start(): void {
    addEventListener('pagehide', this.leave);
    if (isTableCode(this.code)) this.line.dial(tableId(this.code));
    else this.update({ status: 'broken' });
    this.onChange(this.snapshot);
  }

  stop(): void {
    removeEventListener('pagehide', this.leave);
    clearTimeout(this.patience);
    this.line.destroy({ t: 'bye' });
  }

  pick(seat: string): void {
    this.update({ problem: null });
    this.line.send({ t: 'pick', seat });
  }

  drop(): void {
    this.line.send({ t: 'drop' });
  }

  /** Asks for this player's character, now or as soon as the line is back. */
  look(): void {
    this.wantsToLook = true;
    this.update({ asking: true, problem: null });
    if (this.snapshot.status === 'joined') this.line.send({ t: 'look' });
    else this.line.redial();
    clearTimeout(this.patience);
    this.patience = setTimeout(() => this.giveUp('unreachable'), 9000);
  }

  /** Takes the character off the screen again. */
  cover(): void {
    this.update({ role: null });
  }

  retry(): void {
    this.line.redial();
  }

  /** Lets go of a name nobody has looked at when the page is closed. */
  private readonly leave = (): void => this.line.send({ t: 'bye' });

  private giveUp(problem: JoinSnapshot['problem']): void {
    clearTimeout(this.patience);
    this.wantsToLook = false;
    this.update({ asking: false, problem });
  }

  /** Someone who already has a name goes straight to the guide, even before the line is up. */
  private remembered(): PlayerView | null {
    const { name, guide } = this.saved;
    return name ? { names: [], you: { name, waiting: false, kept: true }, dealt: true, again: false, guide } : null;
  }

  private receive(message: ToPlayer): void {
    switch (message.t) {
      case 'view': {
        this.line.confirm();
        const { view } = message;
        this.saved = { ...this.saved, code: this.code, name: view.you && !view.you.waiting ? view.you.name : null, guide: view.guide };
        try {
          localStorage.setItem(STORE, JSON.stringify(this.saved));
        } catch {
          // Private browsing: this phone will be a stranger after a reload.
        }
        const rejoined = this.snapshot.status !== 'joined';
        this.update({ status: 'joined', view });
        if (rejoined && this.wantsToLook) this.line.send({ t: 'look' });
        break;
      }
      case 'character':
        this.giveUp(null);
        this.update({ role: message.role, first: this.snapshot.view?.you?.waiting ?? false });
        this.line.send({ t: 'seen', role: message.role });
        break;
      case 'refused':
        this.giveUp(this.wantsToLook ? 'closed' : 'taken');
        break;
      case 'outdated':
        this.line.hangUp();
        this.update({ status: 'outdated' });
        break;
      case 'pong':
        break;
    }
  }

  private update(patch: Partial<JoinSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.onChange(this.snapshot);
  }
}
