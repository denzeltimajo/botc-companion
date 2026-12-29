import type { ShowCard } from './cards';
import { mayLook } from './claims';
import { hasNominated, onTheBlock, tallyOf, votesNeeded, wasNominated } from './day';
import type { Lesson } from './lessons';
import { defaultMusic, defaultVolumes, halfOf, trackFor, type Moment, type MusicChoices, type Volumes } from './music';
import { nightSteps } from './night';
import { alignmentOf } from './roles';
import { knowsCharacter, players } from './seating';
import type { Alignment, Win, Game, RoleId } from './types';

/**
 * Everything the public screen is allowed to know. Built from scratch on every change, field by field,
 * so nothing private can be passed along by accident. Characters only appear in `card`, which the storyteller
 * sends on purpose at night, and in `reveal`, which is empty until the game is over.
 */
export interface PublicState {
  scene: PublicScene;
  cycle: number;
  /** Night one has begun, and players are being woken one at a time to see who they are. */
  introductions: boolean;
  seats: PublicSeat[];
  /** Where the real screen stands around the table, 0 to 1 clockwise from the first seat. */
  screenAt: number;
  flip: boolean;
  alive: number;
  needed: number;
  vote: PublicVote | null;
  block: { seat: string | null; votes: number; tied: boolean };
  /** Seats named in the current announcement: night deaths or the execution. */
  news: string[];
  /** Dead players who are alive again this morning. Missing from a phone that has not been updated. */
  back?: string[];
  executionDied: boolean;
  /** Was executed, but lives. Missing from a phone that has not been updated. */
  executionSurvived?: boolean;
  card: ShowCard | null;
  /** Only for the Spy's card. */
  grimoire: RevealSeat[] | null;
  reveal: RevealSeat[] | null;
  win: Win | null;
  /** After an execution, ask whether it is over before saying so. */
  suspense: boolean;
  guide: string;
  tips: boolean;
  /** Before the first night: where to scan, and who has been told who they are. Never who that is. */
  join: PublicJoin | null;
  message: string;
  /** A tutorial slide. It says nothing about this game. */
  lesson: Lesson | null;
  /** This is not the real game but a night played for practice, with made-up characters. */
  practice: boolean;
  timer: { left: number; running: boolean } | null;
  /** What to play right now. Null is silence. */
  music: { track: string | null; volume: number; retry?: number };
  voice: boolean;
  /** Goes up each time the storyteller rings the bell. */
  bell: number;
}

export interface PublicJoin {
  url: string;
  ready: string[];
}

export type PublicScene =
  | 'lobby'
  /** Characters are dealt, and players scan to see theirs. */
  | 'join'
  | 'night'
  | 'card'
  | 'wake'
  | 'news'
  | 'day'
  | 'vote'
  | 'execution'
  /** Whether that was the end. Only ever put up by the screen itself, before `ongoing` or `over`. */
  | 'question'
  /** Nobody has won, and the next night is coming. */
  | 'ongoing'
  | 'over'
  | 'guide'
  | 'message'
  | 'lesson'
  | 'blank';

export interface PublicSeat {
  id: string;
  name: string;
  empty: boolean;
  dead: boolean;
  /** A dead player who has not used their last vote yet. */
  ghostVote: boolean;
  /** Has used their nomination today. */
  nominated: boolean;
  /** Has been nominated today, and cannot be again. */
  accused: boolean;
}

export interface PublicVote {
  by: string | null;
  target: string | null;
  stage: 'who' | 'ready' | 'sweep' | 'tally';
  order: string[];
  cursor: number;
  running: boolean;
  votes: string[];
  /** The count, which may be higher than the number of raised hands. Missing from a phone that has not been updated. */
  tally?: number;
  needed: number;
  stepMs: number;
}

/** What the count stands at, as the public screen shows it. */
export const counted = (vote: PublicVote): number => vote.tally ?? vote.votes.length;

export interface RevealSeat {
  id: string;
  role: RoleId;
  believes: RoleId | null;
  tokens: string[];
  /** The side they are on in the end, if it is not the one of their character. */
  turned?: Alignment;
}

/** What the storyteller has chosen for the screen. */
export interface ScreenControls {
  screenAt: number;
  flip: boolean;
  /** `auto` follows the game. The others stay until switched back. */
  scene: 'auto' | 'guide' | 'message' | 'blank';
  message: string;
  timer: { endsAt: number | null; left: number } | null;
  music: MusicChoices;
  volumes: Volumes;
  /** The day's music is muted, wherever it would play, so that everybody can hear each other. The night has its own. */
  muteDay: boolean;
  /** Goes up when the screen should have another try at a video that did not play. */
  retry: number;
  voice: boolean;
  bell: number;
  stepMs: number;
  /** Show every character once the game is over. */
  reveal: boolean;
  /** After an execution, ask “Is it over?” and let everyone wait for the answer. */
  suspense: boolean;
}

export const defaultControls = (): ScreenControls => ({
  screenAt: 0,
  flip: false,
  scene: 'auto',
  message: '',
  timer: null,
  music: defaultMusic(),
  volumes: defaultVolumes(),
  muteDay: false,
  retry: 0,
  voice: false,
  bell: 0,
  stepMs: 1500,
  reveal: true,
  suspense: false,
});

function followGame(game: Game, card: ShowCard | null, joining: boolean): Moment {
  if (game.stage === 'setup') return joining ? 'join' : 'lobby';
  if (game.stage === 'over') return 'over';
  if (game.stage === 'night') return card ? 'card' : 'night';
  if (game.day.morning === 'wake') return 'wake';
  if (game.day.morning === 'news') return 'news';
  if (game.day.vote && game.day.vote.target) return 'vote';
  if (game.day.execution) return game.day.goesOn ? 'ongoing' : 'execution';
  return 'day';
}

const revealSeats = (game: Game, withTokens: (kind: string) => string): RevealSeat[] =>
  game.seats.flatMap((s) =>
    s.kind === 'player' && s.role
      ? [
          {
            id: s.id,
            role: s.role,
            believes: s.believes,
            tokens: s.tokens.map((t) => t.label || withTokens(t.kind)),
            ...(s.turned && s.turned !== alignmentOf(s.role) ? { turned: s.turned } : {}),
          },
        ]
      : [],
  );

interface Extras {
  card: ShowCard | null;
  guide: string;
  tips: boolean;
  joinUrl: string | null;
  lesson: Lesson | null;
  /** Music the screen can play, or null while that is not known. */
  tracks: readonly string[] | null;
  now: number;
  tokenLabel: (kind: string) => string;
}

/** Which slide it is, and nothing else that the phone may know about it. */
const onlyTheSlide = ({ deck, at, picks, roles }: Lesson): Lesson => ({ deck, at, picks: [...picks], ...(roles ? { roles: [...roles] } : {}) });

/**
 * A practice night. It goes through the same function as a real one, so the screen cannot tell the two apart except by the
 * label and the silence: somebody is explaining. `game` was made up for it and has never been near the real one.
 */
export const toPracticeState = (game: Game, card: ShowCard | null, controls: ScreenControls, extras: Omit<Extras, 'card' | 'joinUrl' | 'lesson'>): PublicState => ({
  ...toPublicState(game, { ...controls, scene: 'auto', timer: null }, { ...extras, card, joinUrl: null, lesson: null }),
  practice: true,
  music: { track: null, volume: controls.volumes.night, retry: controls.retry },
});

export function toPublicState(game: Game, controls: ScreenControls, extras: Extras): PublicState {
  const everyone = players(game);
  const joining = extras.joinUrl !== null && everyone.length > 0 && mayLook(game);
  const auto = followGame(game, extras.card, joining);
  // A card for a woken player always wins, and never survives into the day.
  const scene: PublicScene = auto === 'card' ? auto : extras.lesson ? 'lesson' : controls.scene === 'auto' ? auto : controls.scene;
  const card = scene === 'card' ? extras.card : null;
  const living = game.seats.filter((s) => s.kind === 'player' && !s.shownDead).length;
  const vote = game.day.vote;
  // With hands only counted, nobody has written down whose they are. All there is are last votes, which are gone from now on.
  const last = vote?.hands === undefined ? [] : vote.votes;
  const { timer } = controls;

  return {
    scene,
    cycle: game.cycle,
    introductions: game.stage === 'night' && nightSteps(game).some((s) => s.type === 'character' && !game.night.done.includes(s.key)),
    seats: game.seats.map((s) => ({
      id: s.id,
      name: s.name,
      empty: s.kind === 'empty',
      dead: s.shownDead,
      ghostVote: s.ghostVote && !last.includes(s.id),
      nominated: game.stage === 'day' && hasNominated(game, s.id),
      accused: game.stage === 'day' && wasNominated(game, s.id),
    })),
    screenAt: controls.screenAt,
    flip: controls.flip,
    alive: living,
    // Uses the announced count, so an unannounced night death cannot be worked out from the threshold.
    needed: game.stage === 'day' && game.day.morning === 'open' ? votesNeeded(game) : Math.ceil(living / 2),
    vote:
      game.stage === 'day' && vote
        ? {
            by: vote.by,
            target: vote.target,
            stage: vote.stage,
            order: [...vote.order],
            cursor: vote.cursor,
            running: vote.running,
            votes: vote.votes.filter((id) => !last.includes(id)),
            tally: tallyOf(vote),
            needed: Math.max(votesNeeded(game), onTheBlock(game).votes + 1),
            stepMs: controls.stepMs,
          }
        : null,
    block: game.stage === 'day' ? onTheBlock(game) : { seat: null, votes: 0, tied: false },
    news:
      scene === 'news'
        ? [...game.night.deaths]
        : scene === 'execution' && game.day.execution?.seat
          ? [game.day.execution.seat]
          : [],
    back: scene === 'news' ? [...(game.night.revived ?? [])] : [],
    executionDied: scene === 'execution' && (game.day.execution?.died ?? false),
    executionSurvived: scene === 'execution' && (game.day.execution?.survived ?? false),
    card,
    grimoire: card?.kind === 'grimoire' ? revealSeats(game, extras.tokenLabel) : null,
    reveal: game.stage === 'over' && controls.reveal ? revealSeats(game, extras.tokenLabel).map((s) => ({ ...s, tokens: [] })) : null,
    win: game.stage === 'over' ? game.win : null,
    suspense: controls.suspense,
    guide: extras.guide,
    tips: extras.tips,
    join: scene === 'join' ? { url: extras.joinUrl!, ready: everyone.filter(knowsCharacter).map((s) => s.id) } : null,
    message: scene === 'message' ? controls.message : '',
    lesson: scene === 'lesson' ? onlyTheSlide(extras.lesson!) : null,
    practice: false,
    timer: timer
      ? {
          left: timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - extras.now),
          running: timer.endsAt !== null,
        }
      : null,
    // Goes by the game, not by the picture, so the QR code or a message can stay up from night to day.
    music: {
      track: trackFor(scene === 'lesson' ? scene : auto, controls.music, extras.tracks),
      // Muted, a piece goes on without being heard, and is back at once when it is wanted again.
      volume: controls.muteDay && halfOf(auto) === 'day' ? 0 : controls.volumes[halfOf(auto)],
      retry: controls.retry,
    },
    voice: controls.voice,
    bell: controls.bell,
  };
}
