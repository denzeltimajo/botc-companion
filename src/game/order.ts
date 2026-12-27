import { ROLE_IDS, type RoleId } from './types';

/**
 * Who is woken in which order, for every official character, so that any mix of them has one. Taken from the publisher's night
 * sheet, https://github.com/ThePandemoniumInstitute/botc-release (resources/data/nightsheet.json). Characters that this app
 * does not have are left out.
 */
const FIRST_NIGHT =
  'angel buddhist toymaker stormcatcher wraith lordoftyphon kazali apprentice barista bureaucrat thief boffin philosopher alchemist poppygrower ' +
  'yaggababble magician tor minioninfo snitch lunatic summoner demoninfo king sailor marionette engineer preacher lilmonsta lleech xaan poisoner widow ' +
  'courtier wizard snakecharmer godfather organgrinder devilsadvocate eviltwin witch cerenovus fearmonger harpy mezepheles pukka pixie huntsman damsel ' +
  'amnesiac washerwoman librarian investigator chef empath fortuneteller butler grandmother clockmaker dreamer seamstress steward knight noble balloonist ' +
  'shugenja villageidiot bountyhunter nightwatchman cultleader spy ogre highpriestess general chambermaid mathematician leviathan vizier';

const OTHER_NIGHTS =
  'duchess toymaker wraith cacklejack barista bureaucrat thief harlot bonecollector philosopher poppygrower sailor engineer preacher xaan poisoner ' +
  'courtier innkeeper wizard gambler acrobat snakecharmer monk organgrinder devilsadvocate witch cerenovus pithag fearmonger harpy mezepheles ' +
  'scarletwoman summoner lunatic exorcist lycanthrope princess legion imp zombuul pukka shabaloth po fanggu nodashii vortox lordoftyphon vigormortis ojo ' +
  'alhadikhia lleech lilmonsta yaggababble kazali assassin godfather gossip hatter barber sweetheart plaguedoctor sage banshee professor choirboy ' +
  'huntsman damsel amnesiac farmer tinker moonchild grandmother tor ravenkeeper empath fortuneteller undertaker dreamer flowergirl towncrier oracle ' +
  'seamstress juggler balloonist villageidiot king bountyhunter nightwatchman cultleader butler spy highpriestess general chambermaid mathematician riot ' +
  'leviathan';

/** A character's turn, or one of the two for the evil team. */
export type Slot = RoleId | 'minioninfo' | 'demoninfo';

const known: ReadonlySet<string> = new Set([...ROLE_IDS, 'minioninfo', 'demoninfo']);
const slots = (sheet: string): Slot[] => sheet.split(' ').filter((id): id is Slot => known.has(id));

export const FIRST_NIGHT_ORDER: readonly Slot[] = slots(FIRST_NIGHT);
export const OTHER_NIGHT_ORDER: readonly Slot[] = slots(OTHER_NIGHTS);
