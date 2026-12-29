import { otherCharacter, plainId } from './official';
import { FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER, type Slot } from './order';
import { EDITIONS, ROLES, TEAMS, isDemon, isRole, isWhole, teamOf } from './roles';
import type { RoleId } from './types';

/** A set of characters to play with. Some come with the app, and the storyteller can have as many of their own as they like. */
export interface Preset {
  id: string;
  name: string;
  author?: string;
  roles: RoleId[];
  /** Characters from an imported file that this app does not have. They go back into the file when it is exported. */
  others?: Other[];
  /** Whatever else the file said about itself, such as a logo or a house rule. */
  meta?: Record<string, unknown>;
  /** For how many players it was made, if that is not any number. */
  players?: readonly [from: number, to: number];
  /** Made by changing one of the app's own. As long as nothing else is done with it, changing it back removes it again. */
  from?: string;
}

export interface Other {
  id: string;
  name: string;
  /** As it stood in the file. */
  entry: unknown;
}

/** Scripts by the designer of the game that take their characters from several sets. As listed on https://www.botcscripts.com/script/77/4.0.0 */
const SCRIPTS: readonly Preset[] = [
  {
    id: 'ngj',
    name: 'No Greater Joy',
    author: 'Steven Medway',
    roles: ['investigator', 'empath', 'drunk', 'scarletwoman', 'baron', 'imp', 'chambermaid', 'clockmaker', 'artist', 'sage', 'klutz'],
    players: [5, 6],
  },
];

export const OFFICIAL: readonly Preset[] = [...EDITIONS.filter((e) => isWhole(e.id)).map(({ id, name, roles }) => ({ id, name, roles: [...roles] })), ...SCRIPTS];
export const DEFAULT_PRESET = OFFICIAL[0]!;
export const isOfficial = (id: string): boolean => OFFICIAL.some((p) => p.id === id);

/** The players' guide knows by itself what to call a set that was published as one. All others tell it their name. */
export const guideName = ({ id, name }: Pick<Preset, 'id' | 'name'>): { name?: string } => (EDITIONS.some((e) => e.id === id) ? {} : { name });

/** Always in the same order, whatever they were tapped or listed in. */
export const inOrder = (roles: Iterable<RoleId>): RoleId[] => {
  const set = new Set(roles);
  return ROLES.filter((r) => set.has(r.id)).map((r) => r.id);
};
export const sameRoles = (a: readonly RoleId[], b: readonly RoleId[]): boolean => a.length === b.length && inOrder(a).join() === inOrder(b).join();

/** As long as the format allows. */
export const NAME_LENGTH = 50;
const tidy = (name: unknown): string => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH).trim() : '');

/** A name that no other preset has. */
export function freeName(wish: string, presets: readonly Preset[], self?: string): string {
  const name = tidy(wish) || 'My characters';
  const taken = new Set([...OFFICIAL, ...presets].filter((p) => p.id !== self).map((p) => p.name.toLowerCase()));
  for (let n = 1; ; n++) {
    const next = n === 1 ? name : `${name.slice(0, NAME_LENGTH - 4)} ${n}`;
    if (!taken.has(next.toLowerCase())) return next;
  }
}

/** Why nobody can play with this set. Null if they can. */
export function lacks(roles: readonly RoleId[]): string | null {
  if (!roles.some(isDemon)) return 'There is no Demon on this list, and there is no game without one.';
  const good = roles.filter((id) => teamOf(id) === 'townsfolk').length;
  if (good < 3) return 'There are fewer than three Townsfolk on this list. Even the smallest game needs three.';
  if (!roles.some((id) => teamOf(id) === 'minion')) return 'There is no Minion on this list. Every game has at least one.';
  return null;
}

// The files that botcscripts.com and the official script tool use -----------------------------------

type Read = { preset: Omit<Preset, 'id'>; problem?: undefined } | { problem: string; preset?: undefined };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Some tools wrap the list in an object. */
function listIn(data: unknown): { list: unknown[]; about: Record<string, unknown> } | null {
  if (Array.isArray(data)) return { list: data, about: {} };
  if (!isObject(data)) return null;
  for (const key of ['content', 'characters', 'roles', 'script']) if (Array.isArray(data[key])) return { list: data[key], about: { name: data.name, author: data.author } };
  return null;
}

const titled = (id: string): string => id.replace(/[_-]+/g, ' ').replace(/(^|\s)\S/g, (c) => c.toUpperCase()).trim();

/**
 * Reads a script: a list with an entry for each character, which is its id or an object with one, and maybe an entry called
 * `_meta` about the script itself. Older tools write ids with underscores, dashes or apostrophes. All of that is understood.
 */
export function readScript(text: string, fallback = ''): Read {
  let data: unknown;
  try {
    // Some editors put an invisible mark at the beginning of a file.
    data = JSON.parse(text.replace(/^\uFEFF/, '').trim());
  } catch {
    return { problem: 'This is not a script. It should be the JSON file of one, which begins with a square bracket.' };
  }
  const found = listIn(data);
  if (!found) return { problem: 'This file is not a list of characters.' };

  const roles = new Set<RoleId>();
  const others = new Map<string, Other>();
  let meta: Record<string, unknown> = {};
  for (const entry of found.list) {
    const id = typeof entry === 'string' ? entry : isObject(entry) && typeof entry.id === 'string' ? entry.id : null;
    if (id === null) continue;
    if (id === '_meta') {
      if (isObject(entry)) meta = entry;
      continue;
    }
    const plain = plainId(id);
    if (isRole(plain)) roles.add(plain);
    else if (plain) others.set(plain, { id: plain, name: otherCharacter(plain)?.name ?? (isObject(entry) && tidy(entry.name) ? tidy(entry.name) : titled(id)), entry });
  }
  if (roles.size === 0 && others.size === 0) return { problem: 'There are no characters in this file.' };
  if (roles.size === 0) return { problem: 'This app does not have any of these characters yet.' };

  const { id: _, name, author, ...rest } = meta;
  const by = tidy(found.about.author) || tidy(author);
  return {
    preset: {
      // Some tools take the spaces out of the name in the file, so the one a site shows comes first.
      name: tidy(found.about.name) || tidy(name) || tidy(fallback) || 'Imported characters',
      ...(by ? { author: by } : {}),
      roles: inOrder(roles),
      ...(others.size > 0 ? { others: [...others.values()] } : {}),
      ...(Object.keys(rest).length > 0 ? { meta: rest } : {}),
    },
  };
}

/** Characters that an older copy of the app did not have when it imported this. Some of them are here by now. */
export function catchUp(preset: Preset): Preset {
  const { others = [], ...rest } = preset;
  const here = others.filter((o) => isRole(o.id)).map((o) => o.id as RoleId);
  if (here.length === 0) return preset;
  const missing = others.filter((o) => !isRole(o.id));
  return { ...rest, roles: inOrder([...preset.roles, ...here]), ...(missing.length > 0 ? { others: missing } : {}) };
}

const MARKS: ReadonlySet<string> = new Set(['dusk', 'minioninfo', 'demoninfo', 'dawn']);

/** A night order of the script's own goes along with its characters: whoever has left is taken out, and new ones get their usual place. */
function follow(own: unknown, usual: readonly Slot[], ids: ReadonlySet<string>): unknown {
  if (!Array.isArray(own)) return own;
  const order = own.filter((id): id is string => typeof id === 'string' && (MARKS.has(id) || ids.has(plainId(id))));
  usual.forEach((slot, i) => {
    if (!ids.has(slot) || order.some((id) => plainId(id) === slot)) return;
    const before = usual.slice(0, i).reverse().find((s) => order.includes(s));
    order.splice(before ? order.indexOf(before) + 1 : order[0] === 'dusk' ? 1 : 0, 0, slot);
  });
  return order;
}

/** The same file again. Townsfolk first and the Demon last, as everybody is used to, and then whatever the app cannot use. */
export function writeScript({ name, author, roles, others = [], meta = {} }: Omit<Preset, 'id' | 'players'>): string {
  const list = TEAMS.flatMap((team) => roles.filter((id) => teamOf(id) === team));
  const ids = new Set<string>([...list, ...others.map((o) => o.id)]);
  const rest = {
    ...meta,
    ...('firstNight' in meta ? { firstNight: follow(meta.firstNight, FIRST_NIGHT_ORDER, ids) } : {}),
    ...('otherNight' in meta ? { otherNight: follow(meta.otherNight, OTHER_NIGHT_ORDER, ids) } : {}),
  };
  return JSON.stringify([{ id: '_meta', name, author: author ?? '', ...rest }, ...list, ...others.map((o) => o.entry)], null, 2);
}

/** What the storyteller has to know about an imported script, because the app does not do it. */
export function ownRules({ meta = {} }: Pick<Preset, 'meta'>): string[] {
  const rules = Array.isArray(meta.bootlegger) ? meta.bootlegger.filter((rule): rule is string => typeof rule === 'string' && rule.trim() !== '') : [];
  const differs = (own: unknown, usual: readonly Slot[]) => {
    if (!Array.isArray(own)) return false;
    const order = own.map((id) => (typeof id === 'string' ? plainId(id) : '')).filter(isRole);
    return order.join() !== usual.filter((slot) => isRole(slot) && order.includes(slot)).join();
  };
  const order = differs(meta.firstNight, FIRST_NIGHT_ORDER) || differs(meta.otherNight, OTHER_NIGHT_ORDER);
  return [...rules, ...(order ? ['This script has a night order of its own. The app wakes everybody in the usual order.'] : [])];
}

/** The name of a script in the name of its file. Downloads have the version at the end, and a number if there are several. */
export const nameInFile = (file: string): string =>
  file
    .replace(/\.[^.]+$/, '')
    .replace(/\s*\(\d+\)$/, '')
    .replace(/(?:_\d+){1,4}$/, '')
    .replace(/_+/g, ' ')
    .trim();

/** Safe on every system, and still readable. */
export const fileName = (name: string): string => `${name.replace(/[^\p{L}\p{N} _-]+/gu, '').replace(/\s+/g, ' ').trim() || 'script'}.json`;

/** What an import has to say about characters that are missing here. */
export function missingNote(others: readonly Other[]): string {
  const names = others.map((o) => o.name);
  const list = names.length < 2 ? names.join() : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${list} ${names.length === 1 ? 'is' : 'are'} not in this app. ${names.length === 1 ? 'It stays' : 'They stay'} in the file when you export it.`;
}
