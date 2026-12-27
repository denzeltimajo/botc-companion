/**
 * What the characters are called that this app does not have, so that it can say which parts of an imported script it cannot
 * use. Ids are the names without anything but letters, as all tools for the game write them. List from
 * https://github.com/ThePandemoniumInstitute/botc-release (resources/data/roles.json).
 */
const OTHERS = {
  townsfolk:
    'Steward, Knight, Noble, Clockmaker, Shugenja, Pixie, Bounty Hunter, High Priestess, Balloonist, General, Preacher, Village Idiot, Snake Charmer, ' +
    'Mathematician, King, Dreamer, Cult Leader, Flowergirl, Town Crier, Oracle, Acrobat, Lycanthrope, Savant, Alsaahir, Engineer, Nightwatchman, Seamstress, ' +
    'Philosopher, Huntsman, Artist, Fisherman, Princess, Juggler, Alchemist, Cannibal, Amnesiac, Farmer, Sage, Choirboy, Banshee, Magician, Poppy Grower, ' +
    'Atheist',
  outsider:
    'Hermit, Ogre, Golem, Sweetheart, Plague Doctor, Klutz, Barber, Hatter, Mutant, Politician, Zealot, Damsel, Snitch, Heretic, Puzzlemaster',
  minion:
    'Mezepheles, Harpy, Witch, Cerenovus, Fearmonger, Pit-Hag, Psychopath, Wizard, Widow, Xaan, Marionette, Wraith, Summoner, Evil Twin, Goblin, Boomdandy, ' +
    'Vizier, Organ Grinder, Boffin',
  demon:
    'Yaggababble, Lil’ Monsta, No Dashii, Ojo, Kazali, Vigormortis, Vortox, Legion, Fang Gu, Lord of Typhon, Lleech, Al-Hadikhia, Riot, Leviathan',
  traveller:
    'Thief, Bureaucrat, Barista, Harlot, Butcher, Cacklejack, Gunslinger, Matron, Gangster, Bone Collector, Judge, Apprentice, Beggar, Deviant, Scapegoat, ' +
    'Gnome, Bishop, Voudon',
  fabled:
    'Angel, Buddhist, Deus ex Fiasco, Djinn, Doomsayer, Duchess, Ferryman, Fibbin, Fiddler, Hell’s Librarian, Revolutionary, Sentinel, Spirit of Ivory, ' +
    'Toymaker',
  loric:
    'Big Wig, Bootlegger, Gardener, God of Ug, Hindu, Knaves, Pope, Storm Catcher, Tor, Ventriloquist, Zenomancer',
};

export type OtherTeam = keyof typeof OTHERS;

export const plainId = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, '');

const BY_ID = new Map(Object.entries(OTHERS).flatMap(([team, names]) => names.split(', ').map((name) => [plainId(name), { name, team: team as OtherTeam }] as const)));

/** An official character that is not in this app. */
export const otherCharacter = (id: string): { name: string; team: OtherTeam } | undefined => BY_ID.get(id);
