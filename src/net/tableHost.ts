import { Peer, type DataConnection } from 'peerjs';
import { SILENCE_MS, TABLE_VERSION, isMessage, peerOptions, tableId, type FromPlayer, type ToPlayer } from './protocol';

export type TableStatus =
  | 'off'
  | 'starting'
  /** Phones can find the table. */
  | 'ready'
  /** No internet, or the signalling server is down. Phones that are already connected stay connected. */
  | 'offline'
  | 'unsupported';

interface Handlers {
  status: (status: TableStatus) => void;
  /** A phone said hello and wants to know where things stand. */
  joined: (device: string) => void;
  message: (device: string, message: FromPlayer) => void;
  left: (device: string) => void;
}

/** More than any table seats, and few enough that nobody can swamp the storyteller's phone. */
const MAX_PHONES = 40;

/** The storyteller's phone as the place where players' phones come together. Only moves messages, and decides nothing. */
export class TableHost {
  private peer: Peer | null = null;
  private phones = new Map<string, { link: DataConnection; heard: number }>();
  private address: { code: string; token: string } | null = null;
  private tries = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private watchdog: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly on: Handlers) {}

  /** The token lets this phone claim the same code again after a reload. */
  open(code: string, token: string): void {
    if (this.address?.code === code) return;
    this.close();
    this.address = { code, token };
    this.tries = 0;
    this.on.status('starting');
    this.register();
    this.watchdog = setInterval(() => {
      for (const [device, phone] of this.phones) if (Date.now() - phone.heard > SILENCE_MS + 2000) this.forget(device, phone.link);
    }, 2000);
  }

  close(): void {
    if (!this.address) return;
    clearTimeout(this.retry);
    clearInterval(this.watchdog);
    this.address = null;
    this.phones.clear();
    const { peer } = this;
    this.peer = null;
    peer?.destroy();
    this.on.status('off');
  }

  send(device: string, message: ToPlayer): void {
    const link = this.phones.get(device)?.link;
    if (link?.open) void link.send(message);
  }

  devices(): string[] {
    return [...this.phones.keys()];
  }

  private register(): void {
    if (!this.address) return;
    const { code, token } = this.address;
    const old = this.peer;
    this.peer = null;
    old?.destroy();
    const peer = new Peer(tableId(code), { ...peerOptions(), token });
    this.peer = peer;
    peer.on('open', () => {
      if (this.peer !== peer) return;
      this.tries = 0;
      this.on.status('ready');
    });
    peer.on('connection', (link) => this.greet(link));
    // Lost the signalling server only. Phones that are here stay here.
    peer.on('disconnected', () => {
      if (this.peer === peer) this.again();
    });
    peer.on('error', (error) => {
      if (this.peer !== peer) return;
      if (error.type === 'browser-incompatible') this.on.status('unsupported');
      else if (error.type !== 'peer-unavailable') this.again();
    });
  }

  private again(): void {
    clearTimeout(this.retry);
    if (this.tries > 0) this.on.status('offline');
    this.retry = setTimeout(
      () => {
        const { peer } = this;
        if (peer && peer.disconnected && !peer.destroyed) peer.reconnect();
        else if (!peer || peer.destroyed) this.register();
      },
      Math.min(700 * 2 ** this.tries++, 8000),
    );
  }

  private greet(link: DataConnection): void {
    let device: string | null = null;
    // A call that never comes through has been given up on the other side by now.
    setTimeout(() => {
      if (!link.open) link.close();
    }, 15000);
    link.on('data', (data) => {
      if (!isMessage(data)) return;
      const message = data as FromPlayer;
      if (message.t === 'hello') {
        if (message.v !== TABLE_VERSION) {
          void link.send({ t: 'outdated' } satisfies ToPlayer);
          setTimeout(() => link.close(), 1000);
          return;
        }
        if (typeof message.device !== 'string' || message.device.length < 16 || message.device.length > 64) return;
        if (this.phones.size >= MAX_PHONES && !this.phones.has(message.device)) {
          link.close();
          return;
        }
        // The same phone after a reload. Its old connection may take a while to notice.
        const before = this.phones.get(message.device)?.link;
        device = message.device;
        this.phones.set(device, { link, heard: Date.now() });
        if (before && before !== link) before.close();
        this.on.joined(device);
        return;
      }
      const phone = device ? this.phones.get(device) : undefined;
      if (!device || !phone || phone.link !== link) return;
      phone.heard = Date.now();
      if (message.t === 'ping') this.send(device, { t: 'pong' });
      else if (message.t === 'bye') this.forget(device, link);
      else this.on.message(device, message);
    });
    const gone = () => {
      if (device) this.forget(device, link);
    };
    link.on('close', gone);
    link.on('error', gone);
  }

  private forget(device: string, link: DataConnection): void {
    if (this.phones.get(device)?.link !== link) return;
    this.phones.delete(device);
    link.close();
    this.on.left(device);
  }
}
