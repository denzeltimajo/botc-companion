/**
 * Small synthesizer. Every sound is generated, so the app ships no audio files and needs no music licence.
 * Works on any BaseAudioContext, which lets the tests render tracks offline and measure them.
 */

export const midi = (note: number): number => 440 * 2 ** ((note - 69) / 12);

const NOTE_NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'D4', 'Bb3', 'C#5' to a MIDI number. */
export function n(name: string): number {
  const match = /^([A-G])([b#]?)(\d)$/.exec(name);
  if (!match) throw new Error(`Bad note ${name}`);
  const [, letter, accidental, octave] = match;
  return NOTE_NAMES[letter!]! + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0) + (Number(octave) + 1) * 12;
}

export interface Kit {
  ctx: BaseAudioContext;
  /** Plucked string. */
  pluck(note: number, at: number, velocity?: number): void;
  /** Music box: a bright tine with a long tail. */
  box(note: number, at: number, velocity?: number): void;
  /** Soft wooden flute. */
  flute(note: number, at: number, length: number, velocity?: number): void;
  /** Slow string chord. */
  pad(notes: number[], at: number, length: number, velocity?: number): void;
  /** Tower bell. */
  bell(note: number, at: number, velocity?: number, length?: number): void;
  /** Two soft low thumps. */
  heart(at: number, velocity?: number): void;
  /** Clock mechanism. */
  tick(at: number, velocity?: number, low?: boolean): void;
  /** Knuckles on a wooden table. */
  knock(at: number, velocity?: number): void;
  /** Moving air. */
  wind(at: number, length: number, velocity?: number): void;
}

/** Decaying noise, darker towards the end, like a stone room. */
function roomImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const smoothing = 0.35 + 0.6 * t;
      low = low * smoothing + (Math.random() * 2 - 1) * (1 - smoothing);
      data[i] = low * (1 - t) ** 3.2;
    }
  }
  return buffer;
}

function noiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

interface StringSample {
  buffer: AudioBuffer;
  /** Playback speed that corrects the loop's whole-sample length to the exact pitch. */
  rate: number;
}

/** Karplus-Strong: a burst of noise going round a loop one period long, losing its edge each time. */
function stringSample(ctx: BaseAudioContext, frequency: number): StringSample {
  /** Time to fade by 60 dB. Low strings ring longer. */
  const ring = 1.3 + 160 / frequency;
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * ring), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const size = Math.round(ctx.sampleRate / frequency + 0.5);
  const loop = new Float32Array(size);
  let smooth = 0;
  for (let i = 0; i < size; i++) {
    smooth = smooth * 0.55 + (Math.random() * 2 - 1) * 0.45;
    loop[i] = smooth;
  }
  const loss = 10 ** (-3 / (ring * frequency));
  let at = 0;
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const next = (at + 1) % size;
    data[i] = loop[at]!;
    peak = Math.max(peak, Math.abs(loop[at]!));
    // Averaging with the next, newer sample shortens the loop by half a sample.
    loop[at] = (loop[at]! + loop[next]!) * 0.5 * loss;
    at = next;
  }
  const fade = Math.floor(ctx.sampleRate * 0.15);
  for (let i = 0; i < data.length; i++) data[i] = (data[i]! / (peak || 1)) * Math.min(1, (data.length - i) / fade);
  return { buffer, rate: (frequency * (size - 0.5)) / ctx.sampleRate };
}

/** Shared between tracks: buffers are expensive to compute and never change. */
interface Samples {
  room: AudioBuffer;
  noise: AudioBuffer;
  strings: Map<number, StringSample>;
}

const sampleCache = new WeakMap<BaseAudioContext, Samples>();

function samplesFor(ctx: BaseAudioContext): Samples {
  let samples = sampleCache.get(ctx);
  if (!samples) {
    samples = { room: roomImpulse(ctx, 3.6), noise: noiseBuffer(ctx, 3), strings: new Map() };
    sampleCache.set(ctx, samples);
  }
  return samples;
}

export function createKit(ctx: BaseAudioContext, output: AudioNode, wetness = 0.5): Kit {
  const samples = samplesFor(ctx);
  const dry = ctx.createGain();
  const send = ctx.createGain();
  const room = ctx.createConvolver();
  room.buffer = samples.room;
  dry.connect(output);
  send.gain.value = wetness;
  send.connect(room).connect(output);

  const out = (level: number, toRoom: number): GainNode => {
    const gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(dry);
    const wet = ctx.createGain();
    wet.gain.value = toRoom;
    gain.connect(wet).connect(send);
    return gain;
  };

  /** One decaying sine. */
  const partial = (frequency: number, at: number, level: number, decay: number, target: AudioNode) => {
    if (frequency > 14000) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.frequency.value = frequency;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(env).connect(target);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  };

  const burst = (at: number, length: number, frequency: number, q: number, level: number, type: BiquadFilterType, toRoom: number) => {
    const source = ctx.createBufferSource();
    source.buffer = samples.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const env = out(0, toRoom);
    env.gain.setValueAtTime(level, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(env);
    source.start(at, Math.random() * 2, length + 0.05);
  };

  return {
    ctx,
    pluck(note, at, velocity = 0.5) {
      const key = Math.round(note);
      let sample = samples.strings.get(key);
      if (!sample) {
        sample = stringSample(ctx, midi(key));
        samples.strings.set(key, sample);
      }
      const source = ctx.createBufferSource();
      source.buffer = sample.buffer;
      source.playbackRate.value = sample.rate;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 900 + 3600 * velocity;
      source.connect(tone).connect(out(velocity * 0.6, 0.5));
      source.start(at);
    },
    box(note, at, velocity = 0.5) {
      const f = midi(note);
      const target = out(velocity * 0.3, 0.9);
      partial(f, at, 0.75, 2.2, target);
      partial(f * 2.76, at, 0.18, 0.9, target);
      partial(f * 5.4, at, 0.08, 0.35, target);
    },
    flute(note, at, length, velocity = 0.5) {
      const f = midi(note);
      const target = out(velocity * 0.22, 0.8);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const wobble = ctx.createOscillator();
      const depth = ctx.createGain();
      wobble.frequency.value = 4.8;
      depth.gain.setValueAtTime(0, at);
      depth.gain.linearRampToValueAtTime(f * 0.005, at + Math.min(0.5, length * 0.6));
      wobble.connect(depth).connect(osc.frequency);
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = f * 3;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(1, at + 0.09);
      env.gain.setValueAtTime(1, at + Math.max(0.1, length - 0.12));
      env.gain.linearRampToValueAtTime(0, at + length + 0.08);
      osc.connect(tone).connect(env).connect(target);
      osc.start(at);
      wobble.start(at);
      osc.stop(at + length + 0.1);
      wobble.stop(at + length + 0.1);
    },
    pad(notes, at, length, velocity = 0.5) {
      const target = out(1, 0.7);
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.Q.value = 0.4;
      tone.frequency.setValueAtTime(320, at);
      tone.frequency.linearRampToValueAtTime(760, at + length * 0.5);
      tone.frequency.linearRampToValueAtTime(320, at + length);
      const env = ctx.createGain();
      const peak = (velocity * 0.16) / Math.sqrt(notes.length);
      const rise = Math.min(2.4, length * 0.4);
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(peak, at + rise);
      env.gain.setValueAtTime(peak, at + Math.max(rise, length - 0.6));
      env.gain.linearRampToValueAtTime(0, at + length + 1.8);
      tone.connect(env).connect(target);
      for (const note of notes) {
        for (const cents of [-5, 5]) {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = midi(note);
          osc.detune.value = cents;
          osc.connect(tone);
          osc.start(at);
          osc.stop(at + length + 1.9);
        }
      }
    },
    bell(note, at, velocity = 0.5, length = 7) {
      const f = midi(note);
      const target = out(velocity * 0.4, 0.8);
      // Hum, prime, minor third, fifth, octave and upper partials of a cast bell.
      const partials: Array<[number, number, number]> = [
        [0.5, 0.5, 1],
        [1, 0.55, 0.75],
        [1.19, 0.4, 0.55],
        [1.5, 0.18, 0.4],
        [2, 0.42, 0.4],
        [2.74, 0.16, 0.22],
        [3.01, 0.12, 0.18],
        [4.17, 0.09, 0.1],
      ];
      for (const [ratio, level, life] of partials) partial(f * ratio, at, level, length * life, target);
      burst(at, 0.03, 1800, 0.7, velocity * 0.12, 'bandpass', 0.4);
    },
    heart(at, velocity = 0.5) {
      for (const [delay, level] of [
        [0, 1],
        [0.24, 0.7],
      ] as const) {
        const osc = ctx.createOscillator();
        const env = out(0, 0.15);
        osc.frequency.setValueAtTime(78, at + delay);
        osc.frequency.exponentialRampToValueAtTime(42, at + delay + 0.13);
        env.gain.setValueAtTime(0.0001, at + delay);
        env.gain.linearRampToValueAtTime(velocity * level * 0.7, at + delay + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, at + delay + 0.26);
        osc.connect(env);
        osc.start(at + delay);
        osc.stop(at + delay + 0.3);
      }
    },
    tick(at, velocity = 0.5, low = false) {
      burst(at, 0.035, low ? 1500 : 2600, 5, velocity * 0.9, 'bandpass', 0.35);
      const target = out(velocity * 0.12, 0.3);
      partial(low ? 520 : 780, at, 1, 0.06, target);
    },
    knock(at, velocity = 0.5) {
      const target = out(velocity * 0.6, 0.35);
      partial(168, at, 1, 0.11, target);
      partial(312, at, 0.4, 0.06, target);
      burst(at, 0.025, 900, 0.8, velocity * 0.35, 'lowpass', 0.3);
    },
    wind(at, length, velocity = 0.5) {
      const source = ctx.createBufferSource();
      source.buffer = samples.noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.6;
      const base = 260 + Math.random() * 120;
      filter.frequency.setValueAtTime(base, at);
      filter.frequency.linearRampToValueAtTime(base * 1.9, at + length * 0.45);
      filter.frequency.linearRampToValueAtTime(base * 0.8, at + length);
      const env = out(0, 0.5);
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(velocity * 0.1, at + length * 0.45);
      env.gain.linearRampToValueAtTime(0, at + length);
      source.connect(filter).connect(env);
      source.start(at);
      source.stop(at + length + 0.05);
    },
  };
}
