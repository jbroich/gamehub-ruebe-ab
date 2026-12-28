import type { SoundDesign } from "./design.ts";
import { Library, type Record } from "./library.ts";
import { Band, findFirstDesigns, type MusicRequest } from "./music/band.ts";
import type { Piece } from "./music/piece.ts";
import type { KeepOptions, PlayOptions, Speaker } from "./speaker.ts";

export interface Volumes {
  /** From 0 to 1, as the player sees them */
  readonly music: number;
  readonly effects: number;
  readonly isMuted: boolean;
}

/** More at once are only noise, and a slow computer would falter. */
const mostVoices = 40;
/** A sound that comes later than this does not fit the picture any longer. */
const longestDelayMs = 150;
/** Without a sign of life for this long, a loop fades out. */
const leaseSeconds = 0.3;
const loopFadeSeconds = 0.05;
/** A loop does not have to follow every single frame. */
const leaseCheckSeconds = 0.05;
/** What is left of the music while something important sounds */
const duckedMusic = 0.35;
const bandIntervalMs = 200;
/** The master fades out within this time, and then everything stands still. */
const sleepDelayMs = 120;

interface KeptLoop {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly panner: StereoPannerNode;
  renewedAt: number;
}

/** Everything that only exists once the browser allows to make a sound. */
interface Desk {
  readonly context: AudioContext;
  readonly library: Library;
  readonly band: Band;
  readonly master: GainNode;
  readonly effects: GainNode;
  readonly music: GainNode;
  /** Goes down while something important sounds. */
  readonly duck: GainNode;
  /** Whether it can be heard. A new one runs before anybody has decided that. */
  isAwake?: boolean;
}

/**
 * Where all sounds of the page come together. Without a working sound card, or
 * before the player pressed anything, it does nothing at all.
 */
export class Mixer implements Speaker {
  readonly #createContext: () => AudioContext | undefined;
  readonly #record: Record | undefined;
  readonly #musicFiles: ReadonlyMap<string, string>;
  readonly #now: () => number;
  #volumes: Volumes;
  #isHidden = false;
  #hasFailed = false;
  #desk: Desk | undefined;
  /** What to record as soon as there is a desk. */
  #wanted: SoundDesign[] = [];
  /** Whoever wants music, the last one gets it. */
  #requests: MusicRequest[] = [];
  readonly #loops = new Map<string, KeptLoop>();
  #voiceCount = 0;
  #duckedUntil = 0;

  constructor(options: {
    /** Is called once, after the player pressed something. */
    createContext: () => AudioContext | undefined;
    volumes: Volumes;
    now: () => number;
    /** Recorded music, by the names of the pieces it plays instead of. */
    musicFiles?: ReadonlyMap<string, string>;
    /** Only for tests, which have no browser to record anything. */
    record?: Record;
  }) {
    this.#createContext = options.createContext;
    this.#record = options.record;
    this.#musicFiles = options.musicFiles ?? new Map();
    this.#now = options.now;
    this.#volumes = options.volumes;
  }

  /** How many sounds can be heard right now, without the music. */
  get voiceCount(): number {
    return this.#voiceCount;
  }

  /** Has to be called whenever the player presses something. */
  wake(): void {
    if (this.#hasFailed) return;
    if (!this.#desk) {
      const context = this.#createSafely();
      this.#hasFailed = !context;
      if (!context) return;
      this.#desk = this.#build(context);
      this.prepare(this.#wanted);
      this.#wanted = [];
      this.#updateMusic();
      setInterval(() => this.#desk?.band.advance(), bandIntervalMs);
    }
    this.#updateRunning();
  }

  /** Nobody wants to hear a page that is not visible. */
  setHidden(isHidden: boolean): void {
    this.#isHidden = isHidden;
    this.#updateRunning();
  }

  setVolumes(volumes: Volumes): void {
    this.#volumes = volumes;
    const desk = this.#desk;
    if (!desk) return;
    const now = desk.context.currentTime;
    const { effects, music } = volumes;
    desk.effects.gain.setTargetAtTime(toGain(effects), now, 0.02);
    desk.music.gain.setTargetAtTime(toGain(music), now, 0.02);
    this.#updateRunning();
  }

  /** Records sounds in advance, so that none of them comes late. */
  prepare(designs: readonly SoundDesign[]): void {
    const library = this.#desk?.library;
    if (!library) this.#wanted.push(...designs);
    for (const design of designs) void library?.load(design);
  }

  play(design: SoundDesign, options: PlayOptions = {}): void {
    const desk = this.#desk;
    if (!desk || !this.#shouldRun) return;
    const recording = desk.library.find(design);
    if (recording && desk.context.state === "running") {
      this.#start(desk, design, recording, options);
      return;
    }
    // The very first sound comes before anything is ready.
    const askedAt = this.#now();
    void Promise.all([
      desk.library.load(design, { isUrgent: true }),
      desk.context.resume(),
    ]).then(
      ([loaded]) => {
        const isInTime = this.#now() - askedAt <= longestDelayMs;
        if (loaded && isInTime && this.#shouldRun) {
          this.#start(desk, design, loaded, options);
        }
      },
      // A context that was closed by the browser plays nothing any more.
      () => {},
    );
  }

  keep(design: SoundDesign, options: KeepOptions = {}): void {
    const desk = this.#desk;
    if (!desk || !this.#shouldRun || desk.context.state !== "running") return;
    const { volume = 1, pan = 0, pitch = 1, voice = 0 } = options;
    const recording = desk.library.find(design);
    if (!recording) {
      void desk.library.load(design);
      return;
    }
    const name = `${design.name} ${voice}`;
    const now = desk.context.currentTime;
    let loop = this.#loops.get(name);
    if (loop && now < loop.renewedAt + leaseCheckSeconds) return;
    loop ??= this.#startLoop(desk, name, recording, pitch, pan);
    loop.renewedAt = now;
    const { source, gain, panner } = loop;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(volume, now, loopFadeSeconds);
    gain.gain.setTargetAtTime(0, now + leaseSeconds, loopFadeSeconds);
    source.playbackRate.setTargetAtTime(pitch, now, loopFadeSeconds);
    panner.pan.setTargetAtTime(pan, now, loopFadeSeconds);
    source.stop(now + leaseSeconds + 8 * loopFadeSeconds);
  }

  /** Records what these pieces need, so that they can begin at once. */
  prepareMusic(pieces: readonly Piece[]): void {
    this.prepare(pieces.flatMap((piece) => [...findFirstDesigns(piece)]));
  }

  /**
   * Asks for music until the returned function is called. If several do, the
   * last one gets it, and the others go on afterwards.
   */
  requestMusic(request: MusicRequest): () => void {
    // The same object may be asked for twice, and leaves once at a time.
    const own = { ...request };
    this.#requests = [...this.#requests, own];
    this.#updateMusic();
    return () => {
      this.#requests = this.#requests.filter((other) => other !== own);
      this.#updateMusic();
    };
  }

  #updateMusic(): void {
    const request =
      this.#requests.findLast(({ isInFront }) => isInFront) ??
      this.#requests.at(-1);
    void this.#desk?.band.play(request ?? {});
  }

  get #shouldRun(): boolean {
    return !this.#isHidden && !this.#volumes.isMuted;
  }

  /** Whoever hears nothing does not have to calculate anything, either. */
  #updateRunning(): void {
    const desk = this.#desk;
    if (!desk) return;
    const { context, master } = desk;
    const shouldRun = this.#shouldRun;
    // The browser may refuse until the player presses something else.
    const ignore = () => {};
    if (shouldRun && context.state !== "running") {
      context.resume().catch(ignore);
    }
    // Every key comes along here, but only a change is worth the effort.
    if (shouldRun === desk.isAwake) return;
    desk.isAwake = shouldRun;
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(shouldRun ? 1 : 0, now, 0.01);
    if (shouldRun) return;
    setTimeout(() => {
      if (!this.#shouldRun) context.suspend().catch(ignore);
    }, sleepDelayMs);
  }

  #createSafely(): AudioContext | undefined {
    try {
      return this.#createContext();
    } catch (error) {
      console.warn("There is no sound", error);
      return undefined;
    }
  }

  #build(context: AudioContext): Desk {
    const library = new Library(context, this.#record);
    const createGain = (value: number, target: AudioNode): GainNode => {
      const gain = context.createGain();
      gain.gain.value = value;
      gain.connect(target);
      return gain;
    };
    const { music, effects } = this.#volumes;
    const master = createGain(0, connectLimiter(context));
    const effectsGain = createGain(toGain(effects), master);
    const musicGain = createGain(toGain(music), master);
    const duck = createGain(1, musicGain);
    return {
      context,
      library,
      band: new Band(context, library, duck, { files: this.#musicFiles }),
      master,
      effects: effectsGain,
      music: musicGain,
      duck,
    };
  }

  #start(
    desk: Desk,
    design: SoundDesign,
    recording: AudioBuffer,
    { volume = 1, pan = 0, pitch = 1, delay = 0 }: PlayOptions,
  ): void {
    if (this.#voiceCount >= mostVoices && design.level !== "SIGNAL") return;
    const { context, effects } = desk;
    const source = context.createBufferSource();
    source.buffer = recording;
    source.playbackRate.value = pitch;
    const gain = context.createGain();
    gain.gain.value = volume;
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    source.connect(gain).connect(panner).connect(effects);
    this.#voiceCount++;
    source.onended = () => {
      panner.disconnect();
      this.#voiceCount--;
    };
    const startsAt = context.currentTime + delay;
    source.start(startsAt);
    if (design.isImportant) {
      this.#makeRoom(desk, startsAt, startsAt + design.seconds / pitch);
    }
  }

  /** The music steps back until nothing important sounds any longer. */
  #makeRoom({ duck }: Desk, from: number, until: number): void {
    this.#duckedUntil = Math.max(this.#duckedUntil, until);
    duck.gain.cancelScheduledValues(from);
    duck.gain.setTargetAtTime(duckedMusic, from, 0.03);
    duck.gain.setTargetAtTime(1, this.#duckedUntil, 0.35);
  }

  #startLoop(
    { context, effects }: Desk,
    name: string,
    recording: AudioBuffer,
    pitch: number,
    pan: number,
  ): KeptLoop {
    const source = context.createBufferSource();
    source.buffer = recording;
    source.loop = true;
    source.playbackRate.value = pitch;
    const gain = context.createGain();
    gain.gain.value = 0;
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    source.connect(gain).connect(panner).connect(effects);
    source.start();
    const loop = { source, gain, panner, renewedAt: -Infinity };
    this.#loops.set(name, loop);
    source.onended = () => {
      panner.disconnect();
      this.#loops.delete(name);
    };
    return loop;
  }
}

/** Half way up the slider is about half as loud. */
export function toGain(volume: number): number {
  return volume ** 2;
}

/** Everything is measured with room to spare, but nobody has to strain an ear. */
const boost = 1.6;
/** In decibels, from where on the limiter holds back. */
const limit = -3;
const limiterRatio = 20;

/** Keeps the sum of everything from clipping. Usually, it has nothing to do. */
export function connectLimiter(context: BaseAudioContext): AudioNode {
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = limit;
  limiter.knee.value = 0;
  limiter.ratio.value = limiterRatio;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.15;
  // Browsers make everything louder afterwards, as the standard demands. This
  // is that number, turned around.
  const makeUp = context.createGain();
  makeUp.gain.value = 10 ** ((0.6 * limit * (1 - 1 / limiterRatio)) / 20);
  // Too quick even for the limiter, such as many hits in the same moment.
  const guard = context.createWaveShaper();
  guard.curve = createSoftCurve();
  limiter.connect(makeUp).connect(guard).connect(context.destination);
  const input = context.createGain();
  input.gain.value = boost;
  input.connect(limiter);
  return input;
}

/** Changes nothing until it gets really loud, and then nothing gets above 1. */
function createSoftCurve(): Float32Array<ArrayBuffer> {
  const steady = 0.8;
  const rest = 1 - steady;
  const size = 2049;
  return Float32Array.from({ length: size }, (_, index) => {
    const input = (2 * index) / (size - 1) - 1;
    const above = Math.max(0, Math.abs(input) - steady);
    const level = above > 0 ? steady + rest * Math.tanh(above / rest) : 0;
    return above > 0 ? Math.sign(input) * level : input;
  });
}
