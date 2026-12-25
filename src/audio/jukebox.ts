import type { TrackInfo } from '../net/protocol';
import { createKit, n, type Kit } from './instruments';
import { TRACKS, trackById, type Track } from './tracks';

export type Cue = 'bell' | 'nightfall' | 'wake' | 'tick' | 'tock' | 'hand' | 'nominate' | 'toll' | 'quiet' | 'suspense' | 'onward' | 'good' | 'evil';

interface Voice {
  turn(volume: number): void;
  stop(): void;
}

const LOOKAHEAD = 2.5;
const FADE = 2.2;

const CUES: Record<Cue, (kit: Kit, at: number) => void> = {
  bell: (kit, at) => kit.bell(n('D4'), at, 0.8, 6),
  nightfall: (kit, at) => {
    kit.wind(at, 7, 1);
    kit.bell(n('D4'), at, 0.6, 5);
    kit.bell(n('Bb3'), at + 1.3, 0.6, 6);
    kit.bell(n('D3'), at + 2.8, 0.75, 9);
  },
  wake: (kit, at) => {
    ['D4', 'F4', 'A4', 'D5'].forEach((note, i) => kit.bell(n(note), at + i * 0.55, 0.5 + i * 0.08, 5));
    ['F5', 'A5', 'D6'].forEach((note, i) => kit.box(n(note), at + 2.4 + i * 0.16, 0.4));
  },
  tick: (kit, at) => kit.tick(at, 0.7),
  tock: (kit, at) => kit.tick(at, 0.7, true),
  hand: (kit, at) => kit.knock(at, 0.5),
  nominate: (kit, at) => {
    kit.knock(at, 0.8);
    kit.knock(at + 0.19, 0.95);
  },
  toll: (kit, at) => {
    kit.heart(at, 0.9);
    kit.bell(n('D3'), at + 0.1, 0.9, 9);
    kit.bell(n('Eb3'), at + 1.9, 0.35, 7);
  },
  quiet: (kit, at) => kit.bell(n('A3'), at, 0.4, 5),
  // Three heartbeats, each louder than the last, while the screen asks whether it is over.
  suspense: (kit, at) => {
    kit.wind(at, 3.4, 0.7);
    [0, 1, 2].forEach((beat) => kit.heart(at + 0.1 + beat, 0.75 + beat * 0.15));
  },
  // It is not. An interval that wants to go somewhere and does not.
  onward: (kit, at) => {
    kit.heart(at, 1);
    kit.bell(n('D3'), at + 0.05, 0.85, 8);
    kit.bell(n('Ab3'), at + 0.9, 0.4, 7);
  },
  good: (kit, at) => ['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5'].forEach((note, i) => kit.bell(n(note), at + i * 0.22, 0.45, 6)),
  evil: (kit, at) => {
    kit.heart(at, 1);
    ['D3', 'Eb3', 'A3', 'Bb3'].forEach((note, i) => kit.bell(n(note), at + i * 0.3, 0.55, 8));
  },
};

/** Music and sounds for the public screen. Silent until `unlock` runs inside a tap or click. */
export class Jukebox {
  /** The music makes room for a voice, or is back. For whatever else is playing. */
  onDuck: (level: number) => void = () => undefined;
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private cues: Kit | null = null;
  private voice: Voice | null = null;
  private wanted: string | null = null;
  private volume = 0.6;
  private files = new Map<string, { name: string; url: string }>();

  get ready(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Must be called from a user gesture. Safe to call again. */
  async unlock(): Promise<boolean> {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'playback' });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.004;
      limiter.release.value = 0.25;
      limiter.connect(ctx.destination);
      const music = ctx.createGain();
      music.connect(limiter);
      const cues = ctx.createGain();
      cues.gain.value = 0.9;
      cues.connect(limiter);
      this.ctx = ctx;
      this.musicBus = music;
      this.cues = createKit(ctx, cues, 0.45);
    }
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => undefined);
    if (this.ready && this.wanted && !this.voice) this.start(this.wanted);
    return this.ready;
  }

  tracks(): TrackInfo[] {
    return [
      ...TRACKS.map(({ id, name }) => ({ id, name, custom: false })),
      ...[...this.files].map(([id, { name }]) => ({ id, name, custom: true })),
    ];
  }

  /**
   * Songs from this device. They stay here: nothing is uploaded. The same file always gets the same id, so a song that
   * was chosen on another evening is found again once it has been added.
   */
  addFiles(files: Iterable<File>): void {
    for (const file of files) {
      this.files.set(`file-${file.name}-${file.size}`, {
        name: file.name.replace(/\.[^.]+$/, '').slice(0, 60),
        url: URL.createObjectURL(file),
      });
    }
  }

  /** Crossfades to another piece, or to silence. Each keeps its own volume, so a loud night never lifts the day's music as it fades. */
  play(id: string | null, volume = this.volume): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (id === this.wanted) {
      this.voice?.turn(this.volume);
      return;
    }
    this.wanted = id;
    if (!this.ctx) return;
    this.voice?.stop();
    this.voice = null;
    if (id) this.start(id);
  }

  cue(name: Cue): void {
    if (this.ready && this.cues && this.ctx) CUES[name](this.cues, this.ctx.currentTime + 0.02);
  }

  /** Reads an announcement aloud, with the music pulled down underneath. */
  speak(text: string): void {
    if (!('speechSynthesis' in window)) return;
    const line = new SpeechSynthesisUtterance(text);
    line.rate = 0.88;
    line.pitch = 0.8;
    const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
    const voice = voices.find((v) => v.lang === 'en-GB') ?? voices[0];
    if (voice) line.voice = voice;
    const duck = (level: number) => {
      if (this.ctx && this.musicBus) this.musicBus.gain.setTargetAtTime(level, this.ctx.currentTime, 0.2);
      this.onDuck(level);
    };
    line.onstart = () => duck(0.3);
    line.onend = () => duck(1);
    line.onerror = () => duck(1);
    speechSynthesis.cancel();
    speechSynthesis.speak(line);
  }

  dispose(): void {
    this.voice?.stop();
    this.voice = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    for (const { url } of this.files.values()) URL.revokeObjectURL(url);
    void this.ctx?.close();
    this.ctx = null;
  }

  private start(id: string): void {
    const { ctx, musicBus } = this;
    if (!ctx || !musicBus) return;
    const gain = ctx.createGain();
    const level = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + FADE);
    level.gain.value = this.volume;
    gain.connect(level).connect(musicBus);
    const track = trackById(id);
    const file = this.files.get(id);
    const halt = track ? playTrack(ctx, gain, track) : file ? playFile(ctx, gain, file.url) : () => undefined;
    this.voice = {
      turn: (volume) => level.gain.setTargetAtTime(volume, ctx.currentTime, 0.12),
      stop: () => {
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + FADE);
        setTimeout(() => {
          halt();
          gain.disconnect();
          level.disconnect();
        }, FADE * 1000 + 100);
      },
    };
  }
}

/** Keeps scheduling sections a little ahead of the clock. Returns a function that stops it. */
function playTrack(ctx: AudioContext, output: AudioNode, track: Track): () => void {
  const kit = createKit(ctx, output);
  let section = 0;
  let nextAt = ctx.currentTime + 0.15;
  const fill = () => {
    // After the device sleeps the clock may have moved on. Skip what was missed instead of playing it all at once.
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.1;
    while (nextAt < ctx.currentTime + LOOKAHEAD) {
      track.play(kit, section, nextAt, Math.random);
      section++;
      nextAt += track.section;
    }
  };
  fill();
  const timer = setInterval(fill, 500);
  return () => clearInterval(timer);
}

function playFile(ctx: AudioContext, output: AudioNode, url: string): () => void {
  const element = new Audio(url);
  element.loop = true;
  const source = ctx.createMediaElementSource(element);
  source.connect(output);
  void element.play().catch(() => undefined);
  return () => {
    element.pause();
    source.disconnect();
    element.removeAttribute('src');
  };
}
