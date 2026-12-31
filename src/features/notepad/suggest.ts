import { roleName } from '../../game/roles';
import type { RoleId } from '../../game/types';

/** A name the notepad can write out, so that nobody has to type all of it. */
export interface Suggestion {
  name: string;
  /** It is a character. Without one, it is somebody at the table. */
  role?: RoleId;
  /** The part of the notes that it takes the place of: as much of it as is already there, or nothing. */
  from: number;
  to: number;
}

export interface Known {
  /** In seat order. */
  players: readonly string[];
  /** In the order of the guide. */
  roles: readonly RoleId[];
}

/** "Devil’s" is one word, and so is as much of it as has been typed. "Anne-Marie" is two. */
const WORD = /[\p{L}\p{N}\p{M}]+(?:['\u2019][\p{L}\p{N}\p{M}]+)*['\u2019]?/gu;
/** No name has more words than this. */
const LONGEST = 4;

/** Capitals, accents and apostrophes make no difference. Nobody bothers with them on a phone. */
const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\p{M}'\u2019]/gu, '')
    .replace(/[\s-]+/g, ' ')
    .toLowerCase();

const initials = (words: readonly string[]): string => words.map((word) => word[0]).join('');

/**
 * What somebody could be about to write, the best guess first: names that begin the way they typed, then names with a word that
 * does, then initials, as in "ft" for the Fortune Teller. Players come before characters. Between two words it is everybody.
 */
export function suggest(text: string, start: number, end: number, { players, roles }: Known): Suggestion[] {
  const names: Array<Pick<Suggestion, 'name' | 'role'>> = [...[...new Set(players)].map((name) => ({ name })), ...roles.map((role) => ({ name: roleName(role), role }))];
  const everybody = names.map((entry) => ({ ...entry, from: start, to: end }));
  if (start !== end) return everybody;

  const begin = text.lastIndexOf('\n', start - 1) + 1;
  const line = text.slice(begin, start);
  const words = [...line.matchAll(WORD)].slice(-LONGEST);
  const last = words.at(-1);
  const inWord = last !== undefined && last.index + last[0].length === line.length;
  // After a full stop or a comma something new begins, and a space may still be part of a name.
  if (!inWord && !/[\s-]$/.test(line)) return everybody;
  // Somebody may have gone back into a word to mend it. All of it makes way then.
  const rest = inWord ? /^[\p{L}\p{N}\p{M}'\u2019]*/u.exec(text.slice(start))![0] : '';
  const to = start + rest.length;

  const found: Array<Suggestion & { rank: number }> = [];
  for (const entry of names) {
    // Already there, letter by letter.
    if (words.some(({ index }) => text.startsWith(entry.name, begin + index) && begin + index + entry.name.length >= to)) continue;
    const name = plain(entry.name);
    // From as far back as possible: after "Scarlet W" it is not about Washerwomen. And "den" is Den, before it is Dennis.
    const back = words.findIndex(({ index }) => name.startsWith(plain(line.slice(index))));
    if (back >= 0) {
      const { index } = words[back]!;
      found.push({ ...entry, from: begin + index, to, rank: back - (name === plain(line.slice(index)) ? 0.5 : 0) });
      continue;
    }
    if (!inWord) continue;
    const typed = plain(last[0]);
    const parts = name.split(' ');
    if (parts.slice(1).some((part) => part.startsWith(typed))) found.push({ ...entry, from: begin + last.index, to, rank: LONGEST });
    else if (typed.length > 1 && initials(parts).startsWith(typed)) found.push({ ...entry, from: begin + last.index, to, rank: LONGEST + 1 });
  }
  const best = found.sort((a, b) => a.rank - b.rank).map(({ rank: _, ...suggestion }) => suggestion);
  return inWord ? best : [...best, ...everybody.filter(({ name, role }) => !best.some((b) => b.name === name && b.role === role))];
}

/** What comes after a name, given what is there already: a space, unless there is one, or none belongs there. */
export const ending = (rest: string): string => (/^[ \u00a0.,:;!?)]/.test(rest) ? '' : ' ');

/**
 * Whoever has only scanned the code for the guide is a stranger to the storyteller's phone, and has to type every name once. These
 * are the words in their notes that look like one: "Ana: Chef", or "I trust Ana". The word at the caret is still being typed.
 */
export function namesIn(text: string, caret: number, roles: readonly RoleId[]): string[] {
  const taken = new Set(roles.flatMap((role) => plain(roleName(role)).split(' ')));
  const found = new Set<string>();
  let begin = 0;
  for (const line of text.split('\n')) {
    const words = [...line.matchAll(WORD)];
    words.forEach(({ 0: word, index }, i) => {
      const before = words[i - 1];
      const gap = line.slice(before ? before.index + before[0].length : 0, index);
      const rest = line.slice(index + word.length);
      // The first word of a sentence has a capital anyway. It is only a name if the rest is about it.
      const first = !before || /[.!?:]/.test(gap);
      const name = /^\p{Lu}[\p{L}\p{M}'\u2019]*$/u.test(word) && /\p{Ll}/u.test(word) && (!first || /^\s*[:=,\u2013\u2014-]/.test(rest));
      if (name && begin + index + word.length !== caret && !taken.has(plain(word))) found.add(word);
    });
    begin += line.length + 1;
  }
  return [...found];
}
