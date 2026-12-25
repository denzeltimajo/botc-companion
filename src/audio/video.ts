import { videoOf } from '../game/youtube';
import type { VideoInfo, VideoProblem } from '../net/protocol';

/** The part of YouTube's own player that is used here. https://developers.google.com/youtube/iframe_api_reference */
interface Player {
  loadVideoById(video: { videoId: string; startSeconds: number }): void;
  loadPlaylist(list: { list: string; listType: 'playlist'; index: number; startSeconds: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  nextVideo(): void;
  setLoop(loop: boolean): void;
  setVolume(percent: number): void;
  unMute(): void;
  getCurrentTime(): number;
  getPlaylistIndex(): number;
  /** Not in the reference, but there since the beginning. Without it, a video simply has no name. */
  getVideoData?(): { title?: string } | undefined;
  destroy(): void;
}
interface Options {
  host: string;
  videoId?: string;
  width: string;
  height: string;
  playerVars: Record<string, string | number>;
  events: Record<string, (event: { data: number }) => void>;
}
interface YouTube {
  Player: new (element: HTMLElement, options: Options) => Player;
}
declare global {
  interface Window {
    YT?: Partial<YouTube>;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const API = 'https://www.youtube.com/iframe_api';
const [ENDED, PLAYING, BUFFERING] = [0, 1, 3];
const TICK = 100;
const FADE_IN = 2000;
const FADE_OUT = 900;
/** Without a picture for this long, the browser is probably waiting for a tap. */
const STUCK = 5000;
/** Loading for this long means that the connection is gone. */
const STARVED = 20000;
const AGAIN = 30000;
const SONGS_TO_SKIP = 5;

const PROBLEMS: Record<number, VideoProblem> = { 2: 'missing', 100: 'missing', 101: 'forbidden', 150: 'forbidden' };

let loading: Promise<YouTube> | null = null;

/** YouTube's script, asked for only once somebody wants to hear a video. */
function loadYouTube(): Promise<YouTube> {
  loading ??= new Promise<YouTube>((resolve, reject) => {
    const done = () => window.YT?.Player && resolve(window.YT as YouTube);
    if (window.YT?.Player) return void done();
    window.onYouTubeIframeAPIReady = done;
    const script = document.createElement('script');
    const fail = () => {
      loading = null;
      script.remove();
      reject(new Error('YouTube cannot be reached'));
    };
    script.src = API;
    script.async = true;
    script.onerror = fail;
    // It asks for a second script, and that one may be the one that never arrives.
    setTimeout(() => !window.YT?.Player && fail(), STARVED);
    document.head.append(script);
  });
  return loading;
}

/**
 * Music from YouTube, in YouTube's own player. It may only be heard while it can be seen, with nothing in front of it, so
 * `visible` says when the public screen has to make room for it. Two pieces never play at the same time.
 */
export class VideoPlayer {
  /** There is something new to show, or to tell the storyteller's phone. */
  onChange: () => void = () => undefined;
  visible = false;

  private room: HTMLElement | null = null;
  private wanted: { id: string | null; volume: number } = { id: null, volume: 0 };
  private player: Player | null = null;
  private ready = false;
  /** What is in the player, and whether it has been asked to play. */
  private loaded: string | null = null;
  private running = false;
  private state = -1;
  private since = 0;
  private level = 0;
  private sent = -1;
  private ducked = 1;
  private skipped = 0;
  private retry = 0;
  /** Where each video was left, so the second night goes on from there. */
  private places = new Map<string, { time: number; index: number }>();
  private known = new Map<string, VideoInfo>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private later: ReturnType<typeof setTimeout> | undefined;

  /** Where on the page the player goes. */
  attach(room: HTMLElement | null): void {
    if (room === this.room) return;
    this.leave();
    this.room = room;
    this.step();
  }

  /** Plays a link, or nothing. A volume of zero pauses it, so that it goes on where it stopped. */
  play(track: string | null, volume: number, retry = 0): void {
    if (retry !== this.retry) {
      this.retry = retry;
      this.forgive(() => true);
    }
    this.wanted = { id: videoOf(track) ? track : null, volume };
    this.step();
  }

  /** Makes room for a voice. */
  duck(level: number): void {
    this.ducked = level;
    this.step();
  }

  /** Somebody has touched the page, which is what some browsers wait for. */
  nudge(): void {
    if (this.running && this.state !== PLAYING) this.player?.playVideo();
  }

  /** What to tell the storyteller. */
  report(): VideoInfo[] {
    return [...this.known.values()];
  }

  get waiting(): boolean {
    return this.running && this.known.get(this.loaded ?? '')?.problem === 'tap';
  }

  leave(): void {
    clearInterval(this.timer);
    clearTimeout(this.later);
    this.timer = undefined;
    this.keepPlace();
    this.player?.destroy();
    this.room?.replaceChildren();
    Object.assign(this, { player: null, ready: false, loaded: null, running: false, state: -1, level: 0, sent: -1, visible: false });
  }

  private get target(): string | null {
    const { id, volume } = this.wanted;
    const problem = id && this.known.get(id)?.problem;
    return volume > 0 && (!problem || problem === 'tap') ? id : null;
  }

  /** Moves everything one step closer to what is wanted, and keeps going until it is there. */
  private step(): void {
    const { target, player } = this;
    if (target && !player) void this.prepare();
    if (player && this.ready) {
      if (this.running && this.loaded !== target) {
        if (this.fade(0)) this.pause();
      } else if (target && !this.running) this.start(target);
      else if (target) {
        if (this.state === PLAYING) this.fade(this.wanted.volume ** 2 * this.ducked);
        else this.watch(target);
      }
    }
    const busy = this.running || (target !== null && this.ready);
    if (busy && this.timer === undefined) this.timer = setInterval(() => this.step(), TICK);
    else if (!busy) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  /** True once it is there. The ear hears loudness in squares, so half way on the slider sounds like half. */
  private fade(goal: number): boolean {
    this.level += Math.max(-TICK / FADE_OUT, Math.min(TICK / FADE_IN, goal - this.level));
    const percent = Math.round(this.level * 100);
    if (percent !== this.sent) this.player!.setVolume((this.sent = percent));
    return Math.abs(goal - this.level) < 0.001;
  }

  private async prepare(): Promise<void> {
    const { room } = this;
    if (!room) return;
    try {
      const { Player } = await loadYouTube();
      const first = this.target;
      if (this.room !== room || this.player || !first) return;
      const { video, list, start } = videoOf(first)!;
      const element = document.createElement('div');
      room.replaceChildren(element);
      this.player = new Player(element, {
        // Leaves no cookies as long as nothing is played.
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        ...(video ? { videoId: video } : {}),
        playerVars: {
          ...(list ? { listType: 'playlist', list } : { start }),
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          playsinline: 1,
          rel: 0,
          origin: location.origin,
        },
        events: {
          onReady: () => {
            this.ready = true;
            this.loaded = first;
            this.step();
          },
          onStateChange: ({ data }) => this.follow(data),
          onError: ({ data }) => this.stumble(PROBLEMS[data] ?? 'broken'),
          onAutoplayBlocked: () => this.running && this.loaded && this.note(this.loaded, { problem: 'tap' }),
        },
      });
    } catch {
      this.fail('offline');
    }
  }

  private start(id: string): void {
    const { video, list, start } = videoOf(id)!;
    const player = this.player!;
    this.running = true;
    this.since = Date.now();
    this.level = 0;
    this.sent = -1;
    // In this order: taking the mute off turns a volume of nothing up a little.
    player.unMute();
    this.fade(0);
    if (this.loaded === id) player.playVideo();
    else {
      const place = this.places.get(id);
      this.loaded = id;
      this.state = -1;
      if (video) player.loadVideoById({ videoId: video, startSeconds: place?.time ?? start });
      else player.loadPlaylist({ list: list!, listType: 'playlist', index: place?.index ?? 0, startSeconds: place?.time ?? 0 });
    }
    if (!this.known.has(id)) this.known.set(id, { id, title: null, problem: null });
    this.show(true);
  }

  private pause(): void {
    this.keepPlace();
    this.player!.pauseVideo();
    this.running = false;
    this.show(this.target !== null);
  }

  private keepPlace(): void {
    if (!this.player || !this.loaded || !this.ready) return;
    this.places.set(this.loaded, { time: Math.floor(this.player.getCurrentTime() || 0), index: Math.max(0, this.player.getPlaylistIndex() || 0) });
  }

  private follow(state: number): void {
    this.state = state;
    const { loaded, player } = this;
    if (!loaded || !player) return;
    // A list has no name of its own here, only one song after the other.
    const title = videoOf(loaded)?.video ? player.getVideoData?.()?.title : null;
    if (title) this.note(loaded, { title });
    if (state === PLAYING) {
      this.skipped = 0;
      if (videoOf(loaded)?.list) player.setLoop(true);
      this.note(loaded, { problem: null });
      // It came too late, and something else is wanted by now.
      if (!this.running) player.pauseVideo();
    } else if (state === ENDED && this.running) {
      player.seekTo(videoOf(loaded)?.start ?? 0, true);
      player.playVideo();
    }
    if (state === PLAYING || state === BUFFERING) this.since = Date.now();
  }

  /** Asked to play, and not playing yet. */
  private watch(id: string): void {
    const waited = Date.now() - this.since;
    if (this.state === BUFFERING ? waited > STARVED : waited > STUCK && !navigator.onLine) this.fail('offline');
    else if (this.state !== BUFFERING && waited > STUCK) this.note(id, { problem: 'tap' });
  }

  /** One song of a list may be gone without spoiling the rest. */
  private stumble(problem: VideoProblem): void {
    if (videoOf(this.loaded)?.list && this.skipped++ < SONGS_TO_SKIP) this.player?.nextVideo();
    else this.fail(problem);
  }

  private fail(problem: VideoProblem): void {
    const id = this.loaded && this.running ? this.loaded : this.wanted.id;
    if (!id) return;
    if (this.running) {
      this.player?.pauseVideo();
      this.running = false;
      this.loaded = null;
    }
    this.note(id, { problem });
    this.show(false);
    this.step();
    if (problem === 'offline') this.askAgain();
  }

  /** The connection may come back in the middle of the game. */
  private askAgain(): void {
    clearTimeout(this.later);
    this.later = setTimeout(() => {
      fetch(API, { mode: 'no-cors', cache: 'no-store' }).then(
        () => this.forgive((p) => p === 'offline'),
        () => this.askAgain(),
      );
    }, AGAIN);
  }

  private forgive(which: (problem: VideoProblem) => boolean): void {
    let changed = false;
    for (const [id, info] of this.known)
      if (info.problem && which(info.problem)) {
        this.known.set(id, { ...info, problem: null });
        changed = true;
      }
    if (changed) this.onChange();
    this.step();
  }

  private note(id: string, news: Partial<VideoInfo>): void {
    const before = this.known.get(id) ?? { id, title: null, problem: null };
    const now = { ...before, ...news };
    if (this.known.has(id) && now.title === before.title && now.problem === before.problem) return;
    this.known.set(id, now);
    this.onChange();
  }

  private show(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.onChange();
  }
}
