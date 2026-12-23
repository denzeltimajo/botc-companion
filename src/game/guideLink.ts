import { ROLE_IDS, type RoleId } from './types';

/** What the players' guide shows. The whole setting travels inside the link, so no server is needed. */
export interface GuideConfig {
  roles: RoleId[];
  tips: boolean;
}

const VERSION = '1';

/** Packs the role switches and the tips switch into a few characters, which keeps the QR code coarse and easy to scan. */
export function encodeGuide(config: GuideConfig): string {
  let mask = 0;
  ROLE_IDS.forEach((id, i) => {
    if (config.roles.includes(id)) mask += 2 ** i;
  });
  return VERSION + (mask * 2 + (config.tips ? 1 : 0)).toString(36);
}

export function decodeGuide(code: string): GuideConfig | null {
  if (!/^1[0-9a-z]{1,6}$/.test(code)) return null;
  const value = Number.parseInt(code.slice(1), 36);
  const mask = Math.floor(value / 2);
  if (!Number.isSafeInteger(value) || mask >= 2 ** ROLE_IDS.length) return null;
  return {
    roles: ROLE_IDS.filter((_, i) => Math.floor(mask / 2 ** i) % 2 === 1),
    tips: value % 2 === 1,
  };
}

export function guideUrl(config: GuideConfig, page: { origin: string; pathname: string }): string {
  return `${page.origin}${page.pathname.replace(/index\.html$/, '')}#/guide/${encodeGuide(config)}`;
}
