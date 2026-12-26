/** Script order. The guide link stores roles by position in this list, so never reorder it. */
export const ROLE_IDS = [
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
  | 'custom';

export interface Token {
  id: string;
  kind: TokenKind;
  /** The character whose ability placed it. Null for the storyteller's own notes. */
  source: RoleId | null;
  /** Text for custom tokens. */
  label?: string;
  /** Placed by a drunk or poisoned character, so it has no effect. */
  void?: boolean;
}

export interface Seat {
  id: string;
  /** Empty is a gap: room between two people. Only the storyteller sees that it is there. */
  kind: 'player' | 'empty';
  name: string;
  role: RoleId | null;
  /** The Townsfolk a Drunk believes they are. */
  believes: RoleId | null;
  /** The character this player has been shown as their own. For a Drunk, the one they believe in. */
  told: RoleId | null;
  /** The storyteller chose this player's character by hand, so dealing again leaves it alone. */
  given: boolean;
  alive: boolean;
  /** What the town knows. Lags behind `alive` between a night kill and the morning announcement. */
  shownDead: boolean;
  /** A dead player's single remaining vote. */
  ghostVote: boolean;
  tokens: Token[];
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
  /** Character shown. */
  role: RoleId | null;
  number: number | null;
  yes: boolean | null;
  /** Librarian only: there are no Outsiders. */
  none: boolean;
  /** False when the storyteller is giving wrong information. */
  truthful: boolean;
  registers: Registers;
  /** Imp only: who dies instead of the Mayor. Null means the Mayor dies. */
  bounce: string | null;
  /** Imp only: which Minion takes over when the Imp chooses itself. */
  heir: string | null;
}

/** The characters who are shown two players on the first night, and are told what one of the two is. */
export type PairRole = 'washerwoman' | 'librarian' | 'investigator';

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
}

export type NominationOutcome = 'block' | 'tie' | 'short' | 'virgin';

export interface Nomination {
  id: string;
  by: string | null;
  target: string;
  votes: string[];
  /** Votes without a raised hand, added by the storyteller. */
  extra?: number;
  needed: number;
  outcome: NominationOutcome;
}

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
  /** The storyteller points and taps who votes. Otherwise a hand goes round by itself. */
  byHand?: boolean;
}

export interface Execution {
  seat: string | null;
  cause: 'vote' | 'virgin' | 'storyteller' | 'none';
  /** False when an already dead player was executed. */
  died: boolean;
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
  /** With five or six players the evil team normally learns nothing on the first night. The storyteller may tell them anyway. */
  tellEvil: boolean;
  night: NightState;
  day: DayState;
  /** A player who has become the Imp and has not been told yet. */
  pendingDemon: string | null;
  win: Win | null;
  log: LogEntry[];
}
