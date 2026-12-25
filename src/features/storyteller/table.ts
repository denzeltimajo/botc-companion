import { act, actReal, asideStore, createStore, gameStore, isObject, read, realGame, settingsStore, write } from '../../app/store';
import { awaitsCharacter, dropName, freeName, lookUp, pickName, pruneClaims, seatOf, viewFor, type Claims } from '../../game/claims';
import { commitTold } from '../../game/game';
import { joinUrl } from '../../game/guideLink';
import { seatById } from '../../game/seating';
import type { Game } from '../../game/types';
import { TABLE_CODE_LENGTH, isTableCode, randomCode, type FromPlayer } from '../../net/protocol';
import { TableHost, type TableStatus } from '../../net/tableHost';

/** Players' phones, and which of them speaks for whom. Kept apart from the game, so undo never hands a name to someone else. */
interface Table {
  /** Players' phones find this phone under this code. It stays the same while the same people keep playing. */
  code: string;
  /** Proves to the signalling server that a reloaded page is still the same table. */
  token: string;
  /** Players can join. */
  open: boolean;
  /** The game it was opened for. */
  game: string;
  claims: Claims;
}

const STORE = 'belfry.table';
/** How long a name nobody has looked at waits for a phone that dropped out. */
const GRACE = 20000;

const fresh = (): Table => ({ code: randomCode(TABLE_CODE_LENGTH), token: crypto.randomUUID(), open: false, game: '', claims: {} });
const isTable = (value: unknown): value is Table =>
  isObject(value) && typeof value.code === 'string' && isTableCode(value.code) && typeof value.token === 'string' && isObject(value.claims);

export const tableStore = createStore<Table>(read(STORE, isTable) ?? fresh());
export const tableStatus = createStore<TableStatus>('off');

function change(patch: Partial<Table>): void {
  tableStore.set({ ...tableStore.get(), ...patch });
  write(STORE, tableStore.get());
}

/** Lets players join. Opened once per table, and then left open for anyone who is late. */
export function openTable(): void {
  if (!tableStore.get().open) change({ open: true, game: realGame().id });
}

export const tableUrl = (): string => joinUrl(tableStore.get().code, location);

/** Where the public screen sends people to join, if they can. */
export const openTableUrl = (): string | null => (tableStore.get().open ? tableUrl() : null);

/** Puts a name back on the list. Whoever takes it next sees the character, so this is for the storyteller to judge. */
export function releaseSeat(seatId: string): void {
  change({ claims: freeName(tableStore.get().claims, seatId) });
  act(null, (g) => {
    const seat = seatById(g, seatId);
    if (seat) seat.told = null;
  });
}

export type Attendance = 'seen' | 'choosing' | 'missing';

/** How far one player has got. */
export function attendance(game: Game, claims: Claims, seatId: string): Attendance {
  const seat = seatById(game, seatId);
  if (seat && !awaitsCharacter(game, seat)) return 'seen';
  return claims[seatId] ? 'choosing' : 'missing';
}

// Talking to the phones -------------------------------------------------------------------------

/** What each phone was last sent, so it only hears from us when something changed for it. */
const sent = new Map<string, string>();
const leaving = new Map<string, ReturnType<typeof setTimeout>>();

const host: TableHost = new TableHost({
  status: (status) => tableStatus.set(status),
  joined: (device) => {
    clearTimeout(leaving.get(device));
    leaving.delete(device);
    update(device, true);
  },
  message: (device, message) => hear(device, message),
  left: (device) => {
    sent.delete(device);
    clearTimeout(leaving.get(device));
    leaving.set(
      device,
      setTimeout(() => {
        leaving.delete(device);
        change({ claims: dropName(tableStore.get().claims, device) });
      }, GRACE),
    );
  },
});

function update(device: string, always = false): void {
  const { lookAgain, enabled, tips } = settingsStore.get();
  const view = viewFor(realGame(), tableStore.get().claims, device, { again: lookAgain, guide: { roles: enabled, tips } });
  const text = JSON.stringify(view);
  if (!always && sent.get(device) === text) return;
  sent.set(device, text);
  host.send(device, { t: 'view', view });
}

function hear(device: string, message: FromPlayer): void {
  const game = realGame();
  const { claims } = tableStore.get();
  switch (message.t) {
    case 'pick': {
      const next = pickName(game, claims, device, message.seat);
      if (next) change({ claims: next });
      else {
        host.send(device, { t: 'refused' });
        update(device, true);
      }
      break;
    }
    case 'drop':
      change({ claims: dropName(claims, device) });
      break;
    case 'look': {
      const answer = lookUp(game, claims, device, settingsStore.get().lookAgain);
      if (!answer) {
        host.send(device, { t: 'refused' });
        break;
      }
      // Tied to this phone before the character leaves this one.
      change({ claims: answer.claims });
      host.send(device, { t: 'character', role: answer.role });
      break;
    }
    case 'seen': {
      const seat = seatOf(claims, device);
      if (seat && claims[seat]!.kept) actReal((g) => commitTold(g, seat, message.role));
      break;
    }
  }
}

/** The table follows the people. A rematch keeps everyone's phone, and a new group gets a new code. */
function follow(): void {
  const table = tableStore.get();
  if (!table.open) return;
  const game = realGame();
  const claims = pruneClaims(game, table.claims);
  if (game.id !== table.game && Object.keys(claims).length === 0) {
    tableStore.set(fresh());
    write(STORE, tableStore.get());
  } else if (claims !== table.claims || game.id !== table.game) change({ claims, game: game.id });
}

/** Answers players' phones for as long as the storyteller's pages are open. Returns a function that stops. */
export function startTable(): () => void {
  let queued = false;
  const push = () => {
    queued = false;
    follow();
    const { open, code, token } = tableStore.get();
    if (open) host.open(code, token);
    else host.close();
    for (const device of host.devices()) update(device);
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(push);
  };
  queue();
  const stops = [gameStore.subscribe(queue), asideStore.subscribe(queue), settingsStore.subscribe(queue), tableStore.subscribe(queue)];
  return () => {
    stops.forEach((stop) => stop());
    host.close();
    sent.clear();
  };
}
