import { TEAMS, teamOf } from '../roles';
import { ROLE_IDS, TB_IDS, type RoleId, type Team } from '../types';

/** What a character does, in a few words. Next to two others of its type, that is all anybody can take in. Demons all do the same. */
export const DOES: Partial<Record<RoleId, string>> = {
  washerwoman: 'knows a Townsfolk',
  librarian: 'knows an Outsider',
  investigator: 'knows a Minion',
  chef: 'counts evil pairs',
  empath: 'learns something',
  fortuneteller: 'finds the Demon',
  undertaker: 'sees the executed',
  monk: 'protects somebody',
  ravenkeeper: 'learns by dying',
  virgin: 'punishes nominators',
  slayer: 'strikes once',
  soldier: 'safe at night',
  mayor: 'wins in peace',
  butler: 'serves a master',
  drunk: 'has no ability',
  recluse: 'looks evil',
  saint: 'fears execution',
  poisoner: 'breaks an ability',
  spy: 'sees everything',
  scarletwoman: 'takes over',
  baron: 'brings Outsiders',

  grandmother: 'knows a friend',
  sailor: 'cannot die sober',
  chambermaid: 'learns something',
  exorcist: 'stops the Demon',
  innkeeper: 'protects somebody',
  gambler: 'guesses, or dies',
  gossip: 'kills with words',
  courtier: 'makes one drunk',
  professor: 'revives somebody',
  minstrel: 'makes all drunk',
  tealady: 'protects neighbors',
  pacifist: 'prevents executions',
  fool: 'survives once',
  goon: 'changes sides',
  lunatic: 'a fake Demon',
  tinker: 'dies at any time',
  moonchild: 'takes one along',
  godfather: 'avenges Outsiders',
  devilsadvocate: 'stops an execution',
  assassin: 'kills once',
  mastermind: 'gets one more day',

  ogre: 'joins a friend',
  boffin: 'lends an ability',
  marionette: 'evil, unknowingly',

  clockmaker: 'counts the steps',
  artist: 'asks one question',
  sage: 'knows their killer',
  klutz: 'must choose well',
  dreamer: 'sees two faces',
  oracle: 'checks the dead',
  savant: 'hears truth and lie',
  philosopher: 'picks an ability',
};

/** Good ones to meet first: short names, and three of a type that have little in common. All others come after them. */
const FIRST: Record<Team, readonly RoleId[]> = {
  townsfolk: ['empath', 'monk', 'slayer', 'artist', 'sage', 'chef', 'fortuneteller', 'virgin', 'chambermaid', 'innkeeper', 'professor', 'exorcist', 'gambler', 'sailor'],
  outsider: ['drunk', 'recluse', 'saint', 'butler', 'klutz', 'goon', 'tinker', 'moonchild', 'lunatic'],
  minion: ['poisoner', 'spy', 'baron', 'scarletwoman', 'godfather', 'assassin', 'mastermind', 'devilsadvocate'],
  demon: ['imp'],
};
const byRank = (team: Team, roles: readonly RoleId[]): RoleId[] => {
  const first = FIRST[team].filter((id) => roles.includes(id));
  return [...first, ...ROLE_IDS.filter((id) => teamOf(id) === team && roles.includes(id) && !first.includes(id))];
};

/** The characters of one type on this list, the ones to begin with first. Slides about a type nobody can be show the best known ones. */
export function ofType(roles: readonly RoleId[], team: Team): RoleId[] {
  const own = byRank(team, roles);
  return own.length > 0 ? own : byRank(team, TB_IDS);
}

/** Sets of six to show one after the other. Every type is spread over all of them, and nobody comes twice. */
export function sixes(roles: readonly RoleId[]): RoleId[][] {
  const spread = TEAMS.flatMap((team) => byRank(team, roles).map((id, i, all) => ({ id, at: (i + 0.5) / all.length })))
    .sort((a, b) => a.at - b.at)
    .map(({ id }) => id);
  const count = Math.max(1, Math.floor(spread.length / 6));
  return Array.from({ length: count }, (_, i) => spread.slice(i * 6, i * 6 + 6));
}
