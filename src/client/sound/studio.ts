import { createRandom, type Random } from "../../shared/random.ts";
import type { Material } from "./materials.ts";

/**
 * A value that changes over time. Between two points it changes evenly to the
 * ear: from 100 to 200 takes as long as from 200 to 400. Times are in seconds
 * after the beginning of whatever the curve belongs to.
 */
export type Curve = number | readonly CurvePoint[];
export type CurvePoint = readonly [seconds: number, value: number];

/** Where a sound goes: the output, or a tool that changes it on the way. */
export type Target = AudioNode;

interface Source {
  /** When it begins, in seconds after the beginning of the design. */
  readonly at?: number;
  /**
   * How loud it is compared to the rest of the design. Ends with 0 at its last
   * point, which is also when the source is over.
   */
  readonly volume: readonly CurvePoint[];
  readonly into?: Target;
}

export interface Tone extends Source {
  /** In hertz. See `frequencyOf` for notes. */
  readonly pitch: Curve;
  /** A list says how loud every harmonic is, the first one is the pitch. */
  readonly shape?: "sine" | "triangle" | "square" | "sawtooth" | Harmonics;
  /** Goes up and down by this share of the pitch, so many times per second. */
  readonly vibrato?: { readonly perSecond: number; readonly depth: Curve };
}
export type Harmonics = readonly number[];

export interface Noise extends Source {
  /** Compared to white noise. A lower one sounds as if played more slowly. */
  readonly speed?: number;
}

export interface Strike {
  readonly at?: number;
  /** Of its lowest part, in hertz. Large things are low. */
  readonly pitch: number;
  /** From 0 to 1. Whoever hits harder also makes it brighter. */
  readonly force?: number;
  /** Makes it ring longer, or shorter below 1, as if somebody held it. */
  readonly ringing?: number;
  readonly into?: Target;
}

/** 60 dB below full volume, where nobody hears anything any longer. */
const silence = 0.001;
const noiseSeconds = 2;

/** The pitch of a note, by the numbers of MIDI: 69 is the A at 440 Hz. */
export function frequencyOf(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

/**
 * Everything to put a sound together with. Whatever is not listed here can be
 * done with `context`, which is an ordinary one of the Web Audio API.
 */
export class Studio {
  readonly context: BaseAudioContext;
  readonly output: Target;
  /** How long there is something to record. For a loop, longer than its round. */
  readonly seconds: number;
  /** The same numbers for every recording of a design. */
  readonly random: Random;
  #noise: AudioBuffer | undefined;

  constructor(
    context: BaseAudioContext,
    { seconds, seed }: { seconds: number; seed: number },
  ) {
    this.context = context;
    this.output = context.destination;
    this.seconds = seconds;
    this.random = createRandom(seed);
  }

  /** A random number between two others. */
  between(from: number, to: number): number {
    return from + this.random() * (to - from);
  }

  /** Something that vibrates: motors, horns, strings, whistles. */
  tone({ at = 0, pitch, shape = "sine", vibrato, ...source }: Tone): void {
    const oscillator = this.context.createOscillator();
    if (typeof shape === "string") oscillator.type = shape;
    else oscillator.setPeriodicWave(this.#createWave(shape));
    this.#follow(oscillator.frequency, pitch, at);
    this.#play(oscillator, at, source);
    if (!vibrato) return;
    const wobble = this.context.createOscillator();
    wobble.frequency.value = vibrato.perSecond;
    const depth = this.context.createGain();
    // 1200 cents are an octave.
    const cents = (share: number) => 1200 * Math.log2(1 + share);
    const curve = vibrato.depth;
    this.#follow(
      depth.gain,
      typeof curve === "number"
        ? cents(curve)
        : curve.map(([seconds, share]) => [seconds, cents(share)]),
      at,
    );
    wobble.connect(depth).connect(oscillator.detune);
    wobble.start(at);
    wobble.stop(at + endOf(source.volume));
  }

  /** Something that rushes, scrapes or bursts. Send it through a filter. */
  noise({ at = 0, speed = 1, ...source }: Noise): void {
    const player = this.context.createBufferSource();
    player.buffer = this.#recordNoise();
    player.loop = true;
    player.playbackRate.value = speed;
    // Always from another place, or two of them would add up to something odd.
    const offset = this.random() * noiseSeconds;
    this.#play(player, at, source, () => player.start(at, offset));
  }

  /** Something that was calculated, such as a string. */
  replay(
    samples: Float32Array<ArrayBuffer>,
    { at = 0, ...source }: Source,
  ): void {
    const { sampleRate } = this.context;
    const player = this.context.createBufferSource();
    player.buffer = this.context.createBuffer(1, samples.length, sampleRate);
    player.buffer.copyToChannel(samples, 0);
    this.#play(player, at, source);
  }

  /** Something is hit and rings, everything from a crate to a bell. */
  strike(material: Material, options: Strike): void {
    const { at = 0, pitch, force = 0.8, ringing = 1, into } = options;
    const { modes, impact } = material;
    for (const [ratio, volume, seconds] of modes) {
      const frequency = pitch * ratio;
      if (frequency > this.context.sampleRate * 0.45) continue;
      // Soft hits leave out the high parts.
      const brightness = force ** (Math.max(0, Math.log2(ratio)) * 0.8);
      const length = Math.max(0.012, seconds * ringing);
      this.tone({
        at,
        pitch: frequency,
        volume: [
          [0, silence],
          [0.0015, volume * brightness * force],
          [length, 0],
        ],
        into,
      });
    }
    const { volume, seconds, frequency } = impact;
    this.noise({
      at,
      volume: [
        [0, volume * force],
        [seconds, 0],
      ],
      into: this.filter("lowpass", frequency * (0.4 + 0.6 * force), 0.7, into),
    });
  }

  /**
   * Lets through what is below, above or around a frequency. Use it as `into`.
   * @param quality How narrow it is. From 5 on, it whistles along.
   */
  filter(
    type: "lowpass" | "highpass" | "bandpass" | "notch",
    frequency: Curve,
    quality = 0.7,
    into: Target = this.output,
  ): Target {
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = quality;
    this.#follow(filter.frequency, frequency, 0);
    filter.connect(into);
    return filter;
  }

  /**
   * Overdrives whatever goes through it, for everything that is broken, cheap or
   * angry. Use it as `into`.
   * @param amount From 1, warm, to about 20, ruined
   */
  dirt(amount: number, into: Target = this.output): Target {
    const shaper = this.context.createWaveShaper();
    const size = 1025;
    const curve = new Float32Array(size);
    for (let index = 0; index < size; index++) {
      const input = (index / (size - 1)) * 2 - 1;
      // Not the same up and down, which is what makes it sound dirty.
      const pushed = input * amount + 0.12 * amount * input * input;
      curve[index] = Math.tanh(pushed) / Math.tanh(amount * 1.12);
    }
    shaper.curve = curve;
    shaper.oversample = "4x";
    // What is not the same up and down also pushes everything to one side.
    shaper.connect(this.filter("highpass", 25, 0.7, into));
    return shaper;
  }

  /** Changes the volume of whatever goes through it. Use it as `into`. */
  fader(volume: Curve, into: Target = this.output): Target {
    const gain = this.context.createGain();
    this.#follow(gain.gain, volume, 0);
    gain.connect(into);
    return gain;
  }

  /**
   * Gets louder and quieter all the time, like a motor or a rattling plate. Use
   * it as `into`.
   * @param depth From 0, steady, to 1, silent in between
   */
  flutter(
    perSecond: Curve,
    depth: number,
    into: Target = this.output,
    shape: OscillatorType = "sine",
  ): Target {
    const gain = this.context.createGain();
    gain.gain.value = 1 - depth / 2;
    const wobble = this.context.createOscillator();
    wobble.type = shape;
    this.#follow(wobble.frequency, perSecond, 0);
    const strength = this.context.createGain();
    strength.gain.value = depth / 2;
    wobble.connect(strength).connect(gain.gain);
    wobble.start(0);
    gain.connect(into);
    return gain;
  }

  #play(
    source: AudioScheduledSourceNode,
    at: number,
    { volume, into = this.output }: Omit<Source, "at">,
    start = () => source.start(at),
  ): void {
    const gain = this.context.createGain();
    gain.gain.value = 0;
    this.#follow(gain.gain, volume, at, silence);
    source.connect(gain).connect(into);
    start();
    source.stop(at + endOf(volume));
  }

  /** @param least Curves go there instead of 0, which no even way leads to. */
  #follow(param: AudioParam, curve: Curve, at: number, least = 0): void {
    if (typeof curve === "number") {
      param.setValueAtTime(curve, at);
      return;
    }
    let before: number | undefined;
    for (const [seconds, wanted] of curve) {
      const value = Math.max(least, wanted);
      const time = at + seconds;
      if (before === undefined) param.setValueAtTime(value, time);
      else if (before > 0 && value > 0) {
        param.exponentialRampToValueAtTime(value, time);
      } else param.linearRampToValueAtTime(value, time);
      before = value;
    }
  }

  #createWave(harmonics: Harmonics): PeriodicWave {
    const imaginary = new Float32Array([0, ...harmonics]);
    const real = new Float32Array(imaginary.length);
    return this.context.createPeriodicWave(real, imaginary);
  }

  #recordNoise(): AudioBuffer {
    if (this.#noise) return this.#noise;
    const { sampleRate } = this.context;
    const length = noiseSeconds * sampleRate;
    this.#noise = this.context.createBuffer(1, length, sampleRate);
    const samples = this.#noise.getChannelData(0);
    const random = createRandom(4711);
    for (let index = 0; index < length; index++) {
      samples[index] = random() * 2 - 1;
    }
    return this.#noise;
  }
}

function endOf(curve: readonly CurvePoint[]): number {
  return curve.at(-1)?.[0] ?? 0;
}
