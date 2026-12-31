import { EDITIONS } from './roles';
import { ROLE_IDS, TB_IDS, type RoleId } from './types';

/** What the players' guide shows. The whole setting travels inside the link, so no server is needed. */
export interface GuideConfig {
  roles: RoleId[];
  tips: boolean;
  /** Players can take notes in it. */
  notes: boolean;
  /** What the storyteller calls this set of characters, if it is one of their own. */
  name?: string;
}

/** Long names would make the code hard to scan. */
export const GUIDE_NAME = 24;

/** What to call the characters in the guide if they have no name of their own. */
export const guideTitle = ({ roles, name }: Pick<GuideConfig, 'roles' | 'name'>): string =>
  name || EDITIONS.find((e) => roles.every((id) => e.roles.includes(id)))?.name || 'Tonight’s characters';

/**
 * Packs the switches into a few characters, which keeps the QR code coarse and easy to scan. The first version only knows the
 * characters of Trouble Brewing. It is still used for them, so older copies of the app understand it, too. A zero in front stands
 * for a guide without a notepad. That makes no difference to a number, so older copies, which have no notepad, never notice.
 */
export function encodeGuide({ roles, tips, notes, name }: GuideConfig): string {
  const mask = ROLE_IDS.reduce((sum, id, i) => (roles.includes(id) ? sum + (1n << BigInt(i)) : sum), 0n);
  const packed = `${notes ? '' : '0'}${(mask * 2n + (tips ? 1n : 0n)).toString(36)}`;
  const label = name?.trim().slice(0, GUIDE_NAME).trim();
  if (!label && mask < 1n << BigInt(TB_IDS.length)) return `1${packed}`;
  return `2${packed}${label ? `.${encodeURIComponent(label).replace(/%20/g, '+')}` : ''}`;
}

const unpack = (text: string): bigint => [...text].reduce((sum, c) => sum * 36n + BigInt(Number.parseInt(c, 36)), 0n);

export function decodeGuide(code: string): GuideConfig | null {
  const [, version, packed, label] = /^([12])([0-9a-z]{1,60})(?:\.(.*))?$/.exec(code) ?? [];
  if (!version || !packed || (version === '1' && label !== undefined)) return null;
  const value = unpack(packed);
  const mask = value >> 1n;
  // Characters that only a newer copy of the app knows are left out.
  if (version === '1' && mask >= 1n << BigInt(TB_IDS.length)) return null;
  const roles = ROLE_IDS.filter((_, i) => (mask >> BigInt(i)) & 1n);
  let name = '';
  try {
    name = decodeURIComponent((label ?? '').replace(/\+/g, ' ')).trim().slice(0, GUIDE_NAME);
  } catch {
    // Somebody has changed the link by hand.
  }
  return { roles, tips: (value & 1n) === 1n, notes: !/^0./.test(packed), ...(name ? { name } : {}) };
}

interface Page {
  origin: string;
  pathname: string;
}
const home = (page: Page): string => `${page.origin}${page.pathname.replace(/index\.html$/, '')}`;

export const guideUrl = (config: GuideConfig, page: Page): string => `${home(page)}#/guide/${encodeGuide(config)}`;

/** Where players scan to find out who they are. Leads to the storyteller's phone, not to anything stored in the link. */
export const joinUrl = (code: string, page: Page): string => `${home(page)}#/join/${code}`;
