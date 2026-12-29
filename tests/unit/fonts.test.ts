import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** From "U+0020-007E, U+00A0" to a question about a character. */
const within = (ranges: string) => {
  const list = ranges.split(',').map((part) =>
    part
      .trim()
      .replace('U+', '')
      .split('-')
      .map((hex) => Number.parseInt(hex, 16)),
  );
  return (code: number) => list.some(([from = 0, to = from]) => code >= from && code <= to);
};
const css = readFileSync('src/styles/base.css', 'utf8');
/** The faces of the serif: which file, and which characters it is asked for. */
const faces = [...css.matchAll(/@font-face \{[^}]*'Sentry Serif'[^}]*\}/g)].map(([face]) => ({
  file: face.match(/url\('\.\.\/fonts\/([^']+)'\)/)![1]!,
  ranges: face.match(/unicode-range: ([^;]+);/)![1]!.replace(/\s+/g, ' '),
}));
const files = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(folder, entry.name)) : [join(folder, entry.name)]));

describe('the serif', () => {
  it('has a small file for what every text needs and another one for special letters, in three cuts', () => {
    expect(faces.map(({ file }) => file)).toEqual(['serif-headline', 'serif-heading', 'serif-heading-italic'].flatMap((cut) => [`${cut}.woff2`, `${cut}-more.woff2`]));
    for (const { file } of faces) expect([file, readFileSync(`src/fonts/${file}`).length < (file.includes('more') ? 60_000 : 45_000)]).toEqual([file, true]);
  });

  it('is asked for exactly the characters that the script put into the files', () => {
    const script = readFileSync('scripts/fonts.py', 'utf8');
    const made = (suffix: string) => script.match(new RegExp(`'${suffix}': \\(\\s*'(U\\+[^']+)'`))![1];
    for (const { file, ranges } of faces) expect([file, ranges]).toEqual([file, made(file.includes('more') ? '-more' : '')]);
  });

  it('never needs the second file for anything the app itself says', () => {
    const everyday = within(faces[0]!.ranges);
    const special = new Set<string>();
    for (const file of files('src').filter((name) => /\.tsx?$/.test(name)))
      for (const line of readFileSync(file, 'utf8').split('\n'))
        if (!/^\s*(\/\/|\/?\*)/.test(line)) for (const letter of line) if (!everyday(letter.codePointAt(0)!)) special.add(letter);
    expect([...special]).toEqual([]);
  });
});
