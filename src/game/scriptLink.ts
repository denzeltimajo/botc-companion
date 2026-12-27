/**
 * Links to scripts on botcscripts.com: the page of a script, one version of it, its download, or the link that the site itself
 * copies for other tools. Whatever was pasted, nothing but the numbers in it is ever used.
 */
export type ScriptLink =
  /** A script. Without a version, the latest one. */
  | { kind: 'script'; id: number; version: string | null }
  /** The site also counts all versions of all scripts, and that is the number in its links for tools. */
  | { kind: 'version'; id: number };

/** Finds such a link in a message. Null if there is none. */
export function readScriptLink(text: string): ScriptLink | null {
  const path = /(?:^|[^\w.-])(?:https?:\/\/)?(?:www\.)?botcscripts\.com\/([^\s"'<>?#]+)/i.exec(text)?.[1];
  if (!path) return null;
  const script = /^script\/(\d{1,9})(?:\/(\d+(?:\.\d+){0,3}))?(?:\/|$)/i.exec(path);
  if (script) return { kind: 'script', id: Number(script[1]), version: script[2] ?? null };
  const version = /^api\/scripts\/(\d{1,9})(?:\/|$)/i.exec(path);
  return version ? { kind: 'version', id: Number(version[1]) } : null;
}

/** Whether it is about that site at all, even if it does not lead to a script. */
export const isSiteLink = (text: string): boolean => /^\s*(?:https?:\/\/)?(?:www\.)?botcscripts\.com(?:\/\S*)?\s*$/i.test(text);

/** 1, 1.0 and 1.0.0 are the same version. */
const plain = (version: string): string => version.replace(/(?:\.0+)+$/, '');

const numberIn = (address: unknown): number | null => {
  const found = typeof address === 'string' ? /\/api\/scripts\/(\d{1,9})(?:\/|$)/.exec(address) : null;
  return found ? Number(found[1]) : null;
};

/** Finds the version that a link means in what the site says about a script: a list of addresses, one for each version. */
export function versionIn(about: unknown, version: string | null): number | null {
  if (typeof about !== 'object' || about === null) return null;
  const { versions, latest_version: latest } = about as { versions?: unknown; latest_version?: unknown };
  if (version !== null && typeof versions === 'object' && versions !== null) {
    const found = Object.entries(versions).find(([name]) => plain(name) === plain(version));
    if (found) return numberIn(found[1]);
  }
  return numberIn(latest);
}
