import { BAD_MOON_RISING } from './characters/bmr';
import { EXPERIMENTAL } from './characters/exp';
import { SECTS_AND_VIOLETS } from './characters/snv';
import { TROUBLE_BREWING } from './characters/tb';
import { BMR_IDS, EXP_IDS, ROLE_IDS, SNV_IDS, TB_IDS, type Alignment, type RoleId, type Team } from './types';

/** When the character is woken by the storyteller. */
export type Wakes = 'first' | 'every' | 'others' | 'death' | 'never';

export interface Tips {
  /** Advice for the player holding the character. */
  play: string[];
  /** Advice for an evil player claiming it. */
  bluff?: string[];
  /** Advice for everyone else at the table. */
  facing: string[];
}

/** What there is to read about a character. */
export interface About {
  name: string;
  team: Team;
  wakes: Wakes;
  /** The same in words, if there is more to it. */
  when?: string;
  ability: string;
  how: string[];
  tips: Tips;
}

export interface Role extends About {
  id: RoleId;
}

const ABOUT: Record<RoleId, About> = { ...TROUBLE_BREWING, ...BAD_MOON_RISING, ...EXPERIMENTAL, ...SECTS_AND_VIOLETS };

export const ROLES: Role[] = ROLE_IDS.map((id) => ({ id, ...ABOUT[id] }));

const BY_ID = Object.fromEntries(ROLES.map((role) => [role.id, role])) as Record<RoleId, Role>;

export const roleOf = (id: RoleId): Role => BY_ID[id];
export const roleName = (id: RoleId): string => BY_ID[id].name;
export const teamOf = (id: RoleId): Team => BY_ID[id].team;
export const isEvilTeam = (team: Team): boolean => team === 'minion' || team === 'demon';
export const alignmentOf = (id: RoleId): Alignment => (isEvilTeam(teamOf(id)) ? 'evil' : 'good');
export const isDemon = (id: RoleId | null | undefined): id is RoleId => id != null && teamOf(id) === 'demon';
export const isMinion = (id: RoleId | null | undefined): id is RoleId => id != null && teamOf(id) === 'minion';
export const isRole = (id: unknown): id is RoleId => typeof id === 'string' && id in BY_ID;

/** Names as they stand in a text, the longest first. “drunk” on its own is what somebody can be, and not the Drunk. */
const NAMES = new RegExp(`\\b(${[...ROLES].map((r) => r.name).sort((a, b) => b.length - a.length).join('|')})s?\\b`, 'g');
const BY_NAME = new Map(ROLES.map((r) => [r.name, r.id]));
export const namedIn = (text: string): RoleId[] => [...text.matchAll(NAMES)].map(([, name]) => BY_NAME.get(name!)!);

/** What is left to say if only these characters can be in the game. Nobody needs advice about somebody who is not on the list. */
export const linesFor = (listed: readonly RoleId[], lines: readonly string[] = []): string[] => lines.filter((line) => namedIn(line).every((id) => listed.includes(id)));

export const TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon'];

export const TEAM_LABEL: Record<Team, { one: string; many: string; about: string }> = {
  townsfolk: { one: 'Townsfolk', many: 'Townsfolk', about: 'Good characters with useful abilities.' },
  outsider: { one: 'Outsider', many: 'Outsiders', about: 'Good characters who make things harder for their own team.' },
  minion: { one: 'Minion', many: 'Minions', about: 'Evil characters who protect the Demon.' },
  demon: { one: 'Demon', many: 'Demon', about: 'The evil character the town has to kill.' },
};

/** What to call a group of them. In a game there is one Demon, but a set can have several to choose from. */
export const teamTitle = (team: Team, count: number): string => (team === 'demon' && count > 1 ? 'Demons' : TEAM_LABEL[team].many);

/** “2 Outsiders”, “1 Minion” or “no Outsiders”. */
export const teamCount = (team: Team, count: number): string => `${count || 'no'} ${count === 1 ? TEAM_LABEL[team].one : teamTitle(team, count)}`;

/** Where characters come from: the published sets, and whatever else there is. */
export type EditionId = 'tb' | 'bmr' | 'snv' | 'exp';
export const EDITIONS: ReadonlyArray<{ id: EditionId; name: string; roles: readonly RoleId[] }> = [
  { id: 'tb', name: 'Trouble Brewing', roles: TB_IDS },
  { id: 'bmr', name: 'Bad Moon Rising', roles: BMR_IDS },
  // Not sets to play with, only a place to find them.
  { id: 'snv', name: 'Sects & Violets', roles: SNV_IDS },
  { id: 'exp', name: 'Experimental', roles: EXP_IDS },
];
/** The sets that are here in full. */
export const isWhole = (id: EditionId): boolean => id === 'tb' || id === 'bmr';
export const editionOf = (id: RoleId) => EDITIONS.find((e) => e.roles.includes(id))!;

const WAKES_LABEL: Record<Wakes, string> = {
  first: 'Wakes on the first night only',
  every: 'Wakes every night',
  others: 'Wakes every night except the first',
  death: 'Wakes only if killed at night',
  never: 'Does not wake at night',
};

/** With seven or more players the evil team also wakes on the first night to meet each other. */
export function wakesLabel(role: Role): string {
  if (role.when) return role.when;
  if (role.team === 'demon') return 'Wakes on the first night to meet the Minions, then every night to kill';
  if (role.team === 'minion' && role.wakes === 'never') return 'Wakes on the first night to meet the Demon';
  return WAKES_LABEL[role.wakes];
}

/** Whether the character's own turn comes up on such a night. Meeting the evil team is not one. */
export const actsAt = ({ wakes }: Role, night: 'first' | 'others'): boolean => wakes === 'every' || wakes === night || (night === 'others' && wakes === 'death');
