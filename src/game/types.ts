/** Trouble Brewing, in the order of its character sheet. */
export const TB_IDS = [
  'washerwoman',
  'librarian',
  'investigator',
  'chef',
  'empath',
  'fortuneteller',
  'undertaker',
  'monk',
  'ravenkeeper',
  'virgin',
  'slayer',
  'soldier',
  'mayor',
  'butler',
  'drunk',
  'recluse',
  'saint',
  'poisoner',
  'spy',
  'scarletwoman',
  'baron',
  'imp',
] as const;

/** Bad Moon Rising, in the order of its character sheet. */
export const BMR_IDS = [
  'grandmother',
  'sailor',
  'chambermaid',
  'exorcist',
  'innkeeper',
  'gambler',
  'gossip',
  'courtier',
  'professor',
  'minstrel',
  'tealady',
  'pacifist',
  'fool',
  'goon',
  'lunatic',
  'tinker',
  'moonchild',
  'godfather',
  'devilsadvocate',
  'assassin',
  'mastermind',
  'zombuul',
  'pukka',
  'shabaloth',
  'po',
] as const;

/** Characters from other scripts. The publisher calls them experimental. */
export const EXP_IDS = ['ogre', 'boffin', 'marionette'] as const;

/** The characters from Sects & Violets that the app has so far. The first four came with the script No Greater Joy. */
export const SNV_IDS = ['clockmaker', 'artist', 'sage', 'klutz', 'dreamer', 'oracle', 'savant', 'philosopher'] as const;

/**
 * Every character this app knows, by the ids that all tools for the game use. The guide link stores characters by position in
 * this list, so never reorder it, and only ever add at its end.
 */
export const ROLE_IDS = [...TB_IDS, ...BMR_IDS, ...EXP_IDS, ...SNV_IDS] as const;

export type RoleId = (typeof ROLE_IDS)[number];
export type Team = 'townsfolk' | 'outsider' | 'minion' | 'demon';
export type Alignment = 'good' | 'evil';

export type TokenKind =
  | 'poisoned'
  | 'protected'
  | 'herring'
  | 'master'
  | 'townsfolk'
  | 'outsider'
  | 'minion'
  | 'wrong'
  | 'executed'
  | 'spent'
  | 'newdemon'
  | 'custom'
  /** Their ability does not work, whoever made them drunk. */
  | 'drunk'
  /** Cannot die tonight, of whatever cause. */
  | 'safe'
  /** Would survive an execution. */
  | 'pardoned'
  | 'grandchild'
  /** The Exorcist has chosen them. */
  | 'exorcised'
  /** The Gossip has said something true. */
  | 'gossiped'
  /** The Moonchild has chosen them. */
  | 'cursed'
  /** Lives, although everybody thinks they are dead. */
  | 'undead'
  /** The Ogre has chosen them. */
  | 'friend'
  /** The ability that a Philosopher has chosen. It is the one of the character in `source`. */
  | 'gained'
  /** What the Demon has from the Boffin. Never placed on a seat, because it follows from who is what. */
  | 'gift';

export interface Token {
  id: string;
  kind: TokenKind;
  /** The character whose ability placed it. Null for the storyteller's own notes. */
  source: RoleId | null;
  /** Text for custom tokens. */
  label?: string;
  /** Placed by a drunk or poisoned character, so it has no effect. */
  void?: boolean;
  /** Who placed it, if it only lasts for as long as their ability does. */
  by?: string;
  /** Comes off at the beginning of this night. */
  until?: number;
}

export interface Seat {
  id: string;
  /** Empty is a gap: room between two people. Only the storyteller sees that it is there. */
  kind: 'player' | 'empty';
  name: string;
  role: RoleId | null;
  /** The Townsfolk a Drunk believes they are, the Demon a Lunatic does, or the good character a Marionette does. */
  believes: RoleId | null;
  /** The character this player has been shown as their own. For those who are mistaken, the one they believe in. */
  told: RoleId | null;
  /** The storyteller chose this player's character by hand, so dealing again leaves it alone. */
  given: boolean;
  alive: boolean;
  /** What the town knows. Lags behind `alive` between a night kill and the morning announcement. */
  shownDead: boolean;
  /** A dead player's single remaining vote. */
  ghostVote: boolean;
  tokens: Token[];
  /** Whose side they are on, once it is no longer the one of their character. */
  turned?: Alignment;
  /** A Zombuul who has died once. Really alive, but counts as dead for everybody and everything. */
  feigns?: boolean;
}

export interface Registers {
  /** The Recluse counts as evil in this reading. */
  recluse: boolean;
  /** The Spy counts as good in this reading. */
  spy: boolean;
}

/** Everything decided for one night step. Filled in automatically, editable by the storyteller. */
export interface Answer {
  /** Players pointed at, by the woken player or by the storyteller. */
  targets: string[];
  /** Character shown to the player, or named by them. */
  role: RoleId | null;
  /** The same if there are several. */
  roles?: RoleId[];
  number: number | null;
  yes: boolean | null;
  /** Librarian only: there are no Outsiders. */
  none: boolean;
  /** False when the storyteller is giving wrong information. */
  truthful: boolean;
  registers: Registers;
  /** The Demon only: who dies instead of the Mayor. Null means the Mayor dies. */
  bounce: string | null;
  /** Imp only: which Minion takes over when the Imp chooses itself. */
  heir: string | null;
  /** The player has shaken their head: nobody tonight. */
  pass?: boolean;
  /** Left to the storyteller: who of them is drunk, who dies, who comes back. Null is nobody. */
  pick?: string | null;
}

/** The characters who are shown two players on the first night, and are told what one of the two is. */
export type PairRole = 'washerwoman' | 'librarian' | 'investigator';

/** A good player and their character, for the Grandmother. Picked before the first night, like the hints. */
export interface Grandchild {
  /** Who it is for, and which character that player really has. */
  for: string;
  seat: string;
  role: RoleId;
  /** The storyteller picked the player, or the character. */
  chosen: { seat: boolean; role: boolean };
}

/** What a Lunatic is told on the first night, as if they were the Demon. */
export interface Delusion {
  /** Who it is for. */
  for: string;
  minions: string[];
  bluffs: RoleId[];
}

/** What one of them is going to be shown. Picked at random as soon as characters are dealt, and then up to the storyteller. */
export interface Hint {
  /** Who it is for, and which character that player really has. A new hint is picked when either changes. */
  for: string;
  /** What one of the two players is said to be. Null if a Librarian is told that there are no Outsiders. */
  role: RoleId | null;
  targets: string[];
  /** Whether it was true when it was picked. */
  truthful: boolean;
  registers: Registers;
  /** What the storyteller picked by hand. The rest may change to go with it. */
  chosen: { role: boolean; targets: string[] };
}

export interface NightState {
  /** Key of the step on screen. */
  step: string;
  done: string[];
  answers: Record<string, Answer>;
  /** Turns the storyteller went past without waking anybody, each with the line it left in the history. Missing in older saved games. */
  skipped?: Record<string, string>;
  /** Seats that died tonight, in order. */
  deaths: string[];
  /** Those among them whom the Demon has killed. */
  byDemon?: string[];
  /** Dead players who are alive again. The town hears of it in the morning. */
  revived?: string[];
  /** The Goon has been chosen tonight, in which turn, and whether that has changed whose side they are on. */
  goon?: { seat: string; after: string; changed: boolean };
}

/** What somebody chose the last time they were woken. */
export interface Memory {
  cycle: number;
  targets: string[];
  /** Who died of it. */
  killed?: string[];
}

export type NominationOutcome = 'block' | 'tie' | 'short' | 'virgin';

export interface Nomination {
  id: string;
  by: string | null;
  target: string;
  votes: string[];
  /** Votes without a raised hand, added by the storyteller. */
  extra?: number;
  /** See `ActiveVote`. */
  hands?: number;
  needed: number;
  outcome: NominationOutcome;
}

/** How votes are counted: the storyteller counts raised hands, or taps the names of those who raise theirs, or a hand goes round by itself. */
export type CountWay = 'hands' | 'names' | 'clock';

export interface ActiveVote {
  by: string | null;
  target: string | null;
  stage: 'who' | 'ready' | 'sweep' | 'tally';
  /** Seat ids in the order the clock hand visits them. */
  order: string[];
  /** Position in `order`. -1 before the hand starts moving. */
  cursor: number;
  running: boolean;
  votes: string[];
  /** Votes without a raised hand, added by the storyteller. */
  extra?: number;
  /**
   * So many hands, and nobody has written down whose. Only there if that is how the storyteller counts. `votes` then has the
   * dead players who have used their last vote, and nobody else.
   */
  hands?: number;
  /** The storyteller taps the names of those who vote. With neither of the two, a hand goes round by itself. */
  byHand?: boolean;
}

export interface Execution {
  seat: string | null;
  cause: 'vote' | 'virgin' | 'storyteller' | 'none';
  /** False when an already dead player was executed, and when somebody survived it. */
  died: boolean;
  /** Was executed, but lives. */
  survived?: boolean;
}

export interface DayState {
  /** Everyone has been woken, then the deaths are announced, then the day is open. */
  morning: 'wake' | 'news' | 'open';
  nominations: Nomination[];
  vote: ActiveVote | null;
  /** Null while nominations are still possible. */
  execution: Execution | null;
  /** The town has been told that nobody has won yet. The last thing before the night. */
  goesOn: boolean;
  /** Everybody who died today. Missing in older saved games. */
  deaths?: string[];
  /** Who has been told two things today, as the Savant. */
  visits?: string[];
}

export interface LogEntry {
  id: string;
  when: string;
  text: string;
}

export interface Win {
  team: Alignment;
  reason: string;
}

export interface Game {
  v: 1;
  id: string;
  stage: 'setup' | 'night' | 'day' | 'over';
  /** Night 1 and day 1 share cycle 1. Zero during setup. */
  cycle: number;
  seats: Seat[];
  bag: RoleId[];
  /** Characters the storyteller put in the bag by hand. A new draw leaves them alone. */
  picked: RoleId[];
  /**
   * Before the first night: the storyteller is done, and players may look at their characters. Whenever characters change
   * hands it is off again, so there is always time to decide things in peace.
   */
  mayLook: boolean;
  /** Three good characters nobody has, for the Demon to hide behind. */
  bluffs: RoleId[];
  /** What the first night will bring for those who are shown two players. Missing in older saved games. */
  hints?: Partial<Record<PairRole, Hint>>;
  grandchild?: Grandchild;
  delusion?: Delusion;
  /** The good character whose ability the Demon has as well, if there is a Boffin. */
  gift?: RoleId;
  /** With five or six players the evil team normally learns nothing on the first night. The storyteller may tell them anyway. */
  tellEvil: boolean;
  night: NightState;
  day: DayState;
  /** A player who has become the Demon and has not been told yet. */
  pendingDemon: string | null;
  /** The last choice of everybody who has made one, by the key of their turn. */
  memory?: Record<string, Memory>;
  /** The Demon has been executed, but there is a Mastermind. The day on which everything is decided. */
  lastDay?: number;
  win: Win | null;
  log: LogEntry[];
}
