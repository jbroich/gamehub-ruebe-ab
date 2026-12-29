/**
 * Records and measures the sounds of the game, for `sound.spec.ts` and
 * `render-sounds.ts`. Nothing of it needs a sound card.
 */
import type { Level } from "../../src/client/sound/design.ts";
import {
  measureAverageLoudness,
  measureLoudness,
} from "../../src/client/sound/loudness.ts";
import type { Samples } from "../../src/client/sound/recording.ts";
import { loadTake, recordOrLoad } from "../../src/client/sound/takes.ts";
import { takes } from "../../src/client/sound/effects/takes.ts";
import { connectLimiter, toGain } from "../../src/client/sound/mixer.ts";
import { closing } from "../../src/client/sound/music/closing.ts";
import { musicFiles } from "../../src/client/sound/music/files.ts";
import { moods } from "../../src/client/sound/music/moods.ts";
import { market } from "../../src/client/sound/music/market.ts";
import type { Piece } from "../../src/client/sound/music/piece.ts";
import { brawl } from "../../src/client/sound/music/brawl.ts";
import { chase } from "../../src/client/sound/music/chase.ts";
import { losing, winning } from "../../src/client/sound/music/finale.ts";
import { kitchen } from "../../src/client/sound/music/kitchen.ts";
import { nerves } from "../../src/client/sound/music/nerves.ts";
import { sneak } from "../../src/client/sound/music/sneak.ts";
import { work } from "../../src/client/sound/music/work.ts";
import { usualVolumes } from "../../src/client/sound/settings.ts";
import {
  drawSound,
  encodeWave,
  findPeak,
  measureEnvelope,
  measureSpectrum,
  findLargestJump,
  removeBass,
  type Spectrum,
} from "./analysis.ts";
import { catalog } from "./catalog.ts";
import { renderPiece } from "./render-music.ts";

export interface Measurement extends Spectrum {
  readonly name: string;
  readonly group: string;
  readonly level: Level;
  readonly isLoop: boolean;
  readonly seconds: number;
  readonly loudness: number;
  /** The same on the small speakers of a laptop. */
  readonly laptopLoudness: number;
  readonly average: number;
  readonly peak: number;
  /** Until something can be heard. Whatever answers a key must not wait. */
  readonly delayMs: number;
  /** How loud the last 8 ms are, compared to the loudest ones. */
  readonly rest: number;
  /** The first and the last sample, from which nothing may jump to silence. */
  readonly edges: readonly [first: number, last: number];
  /** From one sample to the next. A higher one at the edges is a click. */
  readonly largestJump: number;
  /** How long it took to record it. */
  readonly recordingMs: number;
}

declare global {
  interface Window {
    sounds: {
      names: () => string[];
      measure: (name: string) => Promise<Measurement>;
      /** Puts a file with a tone of 440 hertz in the place of a design. */
      measureTake: (
        name: string,
        file: { seconds: number; silence: number; pitch: number },
      ) => Promise<{
        versions: number;
        seconds: number;
        loudness: number;
        pitch: number;
        /** How loud it is right after the start and at the very end. */
        first: number;
        last: number;
      }>;
      /** As the content of a file, in base 64. */
      encode: (name: string) => Promise<string>;
      draw: (name: string, width: number, height: number) => Promise<string>;
      /** Plays several sounds, each at its time, as one file in base 64. */
      mix: (cues: readonly MixCue[], seconds: number) => Promise<Mix>;
      /**
       * Plays music from a bar on, and measures it.
       */
      perform: (
        piece: string,
        fromBar: number,
        seconds: number,
        options?: PerformanceOptions,
      ) => Promise<Performance>;
      /**
       * Makes a file of some bars, puts it in the place of the piece, and
       * listens to several rounds of it.
       */
      performTape: (piece: string, barCount: number) => Promise<TapeTest>;
      /** Listens to the recording that the game has of a piece, until its end. */
      performRecording: (piece: string) => Promise<TapeTest>;
      /** The names of all pieces with a recording */
      recordings: () => string[];
    };
  }
}

/** One sound at a certain time, in seconds. */
export interface MixCue {
  readonly name: string;
  readonly at: number;
  readonly volume?: number;
  readonly pan?: number;
  readonly pitch?: number;
  /** For loops, how long they go on. */
  readonly seconds?: number;
}

export interface Mix {
  readonly wave: string;
  readonly peak: number;
}

export interface PerformanceOptions {
  /** Leaves out everybody else, to compare who is how loud. */
  readonly soloist?: string;
  /** As it sounds while the game is explained. */
  readonly isWaiting?: boolean;
  /** When the game is over, in seconds. Before that, it gets urgent. */
  readonly endsAfter?: number;
}

export interface TapeTest {
  readonly average: number;
  readonly peak: number;
  readonly longestSilence: number;
  /** From one sample to the next where the end meets the beginning, */
  readonly jumpAtSeam: number;
  /** and anywhere else. */
  readonly largestJump: number;
}

export interface Performance {
  readonly loudness: number;
  readonly average: number;
  readonly peak: number;
  /** What is left of the average on the small speakers of a laptop. */
  readonly laptopAverage: number;
  /** The longest time in which nobody plays anything, in seconds. */
  readonly longestSilence: number;
  /** Both in base 64 */
  readonly wave: string;
  readonly picture: string;
}

const sampleRate = 44_100;
// Some pieces only exist as recordings, and only the moods know them.
const pieces = new Set([
  market,
  chase,
  sneak,
  brawl,
  work,
  kitchen,
  nerves,
  winning,
  losing,
  closing,
  ...Object.values(moods).flatMap(({ piece }) => piece ?? []),
]);
const recordings = new Map<string, Promise<Samples>>();

/** Every version of a recording is a sound of its own, such as `die #2`. */
function listNames(): string[] {
  return catalog.flatMap(({ design: { name } }) =>
    (takes.get(name)?.addresses ?? [name]).map((_, version) =>
      version === 0 ? name : `${name} #${version + 1}`,
    ),
  );
}

function findEntry(name: string) {
  const [known] = name.split(" #");
  const entry = catalog.find(({ design }) => design.name === known);
  if (!entry) throw new Error(`There is no sound ${name}`);
  return entry;
}

function findPiece(name: string): Piece {
  const piece = [...pieces].find((one) => one.name === name);
  if (!piece) throw new Error(`There is no piece ${name}`);
  return piece;
}

const quarter = (sample: number) => sample / 4;

function find(name: string): Promise<Samples> {
  const known = recordings.get(name);
  if (known) return known;
  const version = Number(name.split(" #")[1] ?? 1) - 1;
  const recording = recordOrLoad(findEntry(name).design, sampleRate).then(
    (versions) => {
      const samples = versions[version];
      if (!samples) throw new Error(`There is no recording of ${name}`);
      return samples;
    },
  );
  recordings.set(name, recording);
  return recording;
}

export function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let from = 0; from < bytes.length; from += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(from, from + 0x8000));
  }
  return btoa(text);
}

/** In shares of full volume, what nobody hears any more behind a game. */
const inaudible = 0.004;

function findLongestSilence(samples: Float32Array): number {
  const sliceSeconds = 0.05;
  let [since, longest] = [0, 0];
  const slice = Math.round(sliceSeconds * sampleRate);
  for (const volume of measureEnvelope(samples, slice)) {
    since = volume < inaudible ? since + sliceSeconds : 0;
    longest = Math.max(longest, since);
  }
  return longest;
}

window.sounds = {
  names: listNames,
  async measureTake(name, { seconds, silence, pitch }) {
    const { design } = findEntry(name);
    // Much quieter than it should be, as files from elsewhere may be.
    const tone = Float32Array.from(
      { length: (silence + seconds) * sampleRate },
      (_, index) =>
        index < silence * sampleRate
          ? 0
          : 0.1 * Math.sin((2 * Math.PI * 440 * index) / sampleRate),
    );
    const file = new Blob([encodeWave([tone], sampleRate)]);
    const address = URL.createObjectURL(file);
    const versions = await loadTake(
      design,
      { addresses: [address, address], pitch },
      sampleRate,
    );
    const [samples = new Float32Array()] = versions;
    const crossings = samples.filter(
      (sample, index) => sample >= 0 && (samples[index - 1] ?? 0) < 0,
    );
    // Whole waves, or every slice would be as loud as it happens to begin.
    const slice = Math.round((5 / 440) * sampleRate);
    const envelope = measureEnvelope(samples, slice);
    return {
      versions: versions.length,
      seconds: samples.length / sampleRate,
      loudness: measureLoudness(samples, sampleRate),
      pitch: (crossings.length * sampleRate) / samples.length,
      first: envelope[1] ?? 0,
      last: envelope.at(-1) ?? 0,
    };
  },
  async measure(name) {
    const { group, design } = findEntry(name);
    recordings.delete(name);
    const startedAt = performance.now();
    const samples = await find(name);
    const recordingMs = performance.now() - startedAt;
    const slice = Math.round(0.002 * sampleRate);
    const envelope = measureEnvelope(samples, slice);
    const loudest = Math.max(...envelope);
    const start = envelope.findIndex((value) => value > loudest / 100);
    const rest = Math.max(...envelope.slice(-4)) / loudest;
    return {
      name,
      group,
      level: design.level,
      isLoop: design.isLoop ?? false,
      seconds: samples.length / sampleRate,
      loudness: measureLoudness(samples, sampleRate),
      laptopLoudness: measureLoudness(
        removeBass(samples, sampleRate),
        sampleRate,
      ),
      average: measureAverageLoudness(samples, sampleRate),
      peak: findPeak(samples),
      delayMs: start * 2,
      rest,
      edges: [samples[0] ?? 0, samples.at(-1) ?? 0],
      largestJump: findLargestJump(samples),
      recordingMs,
      ...measureSpectrum(samples, sampleRate),
    };
  },
  encode: async (name) => toBase64(encodeWave([await find(name)], sampleRate)),
  async draw(name, width, height) {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width, height });
    drawSound(canvas, await find(name), sampleRate, name);
    return canvas.toDataURL("image/png").split(",")[1] ?? "";
  },
  async mix(cues, seconds) {
    const length = Math.ceil(seconds * sampleRate);
    const context = new OfflineAudioContext(2, length, sampleRate);
    const sum = connectLimiter(context);
    const effects = context.createGain();
    // As loud as in the game, as long as nobody touches the slider.
    effects.gain.value = toGain(usualVolumes.effects);
    effects.connect(sum);
    for (const cue of cues) {
      const { at, volume = 1, pan = 0, pitch = 1 } = cue;
      const samples = await find(cue.name);
      const source = context.createBufferSource();
      source.buffer = context.createBuffer(1, samples.length, sampleRate);
      source.buffer.copyToChannel(samples, 0);
      source.playbackRate.value = pitch;
      const gain = context.createGain();
      gain.gain.value = volume;
      const panner = context.createStereoPanner();
      panner.pan.value = pan;
      source.connect(gain).connect(panner).connect(effects);
      source.start(at);
      if (cue.seconds === undefined) continue;
      source.loop = true;
      gain.gain.setTargetAtTime(0, at + cue.seconds, 0.05);
      source.stop(at + cue.seconds + 0.4);
    }
    const mixed = await context.startRendering();
    const channels = [mixed.getChannelData(0), mixed.getChannelData(1)];
    return {
      wave: toBase64(encodeWave(channels, sampleRate)),
      peak: Math.max(...channels.map(findPeak)),
    };
  },
  async perform(name, fromBar, seconds, { soloist, ...options } = {}) {
    const whole = findPiece(name);
    const piece: Piece = {
      ...whole,
      compose: (bar, urgency) =>
        whole
          .compose(bar, urgency)
          .filter(({ instrument }) => !soloist || instrument.name === soloist),
    };
    const music = await renderPiece(piece, {
      ...options,
      fromBar,
      seconds,
      sampleRate,
    });
    const channels = [music.getChannelData(0), music.getChannelData(1)];
    const [left = new Float32Array(), right = left] = channels;
    const middle = left.map((one, index) => (one + (right[index] ?? 0)) / 2);
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width: 1400, height: 500 });
    drawSound(canvas, middle, sampleRate, name);
    return {
      loudness: measureLoudness(middle, sampleRate),
      average: measureAverageLoudness(middle, sampleRate),
      peak: Math.max(findPeak(left), findPeak(right)),
      longestSilence: findLongestSilence(middle),
      laptopAverage: measureAverageLoudness(
        removeBass(middle, sampleRate),
        sampleRate,
      ),
      wave: toBase64(encodeWave(channels, sampleRate)),
      picture: canvas.toDataURL("image/png").split(",")[1] ?? "",
    };
  },
  async performTape(name, barCount) {
    const piece = findPiece(name);
    const barSeconds = (piece.beatsPerBar * 60) / piece.tempoAt(0);
    const seconds = barCount * barSeconds;
    // Whatever still rings at the end belongs to the beginning of the loop, so
    // the second round is the one to keep.
    const played = await renderPiece(piece, {
      fromBar: 0,
      seconds: 2 * seconds,
      sampleRate,
    });
    const length = Math.round(seconds * sampleRate);
    const round = [0, 1].map((channel) =>
      // Much quieter than it should be, as files from elsewhere may be.
      played
        .getChannelData(channel)
        .slice(length, 2 * length)
        .map(quarter),
    );
    const file = new Blob([encodeWave(round, sampleRate)]);
    const address = URL.createObjectURL(file);
    const music = await renderPiece(piece, {
      fromBar: 0,
      seconds: 2.5 * seconds,
      sampleRate,
      files: new Map([[name, address]]),
    });
    return listenToTape(music, seconds);
  },
  recordings: () => [...musicFiles.keys()],
  async performRecording(name) {
    const address = musicFiles.get(name);
    if (!address) throw new Error(`There is no recording of ${name}`);
    const response = await fetch(address);
    const decoder = new OfflineAudioContext(2, 1, sampleRate);
    const { duration } = await decoder.decodeAudioData(
      await response.arrayBuffer(),
    );
    const piece = findPiece(name);
    const music = await renderPiece(piece, {
      fromBar: 0,
      // A bit of the second round, if there is one
      seconds: duration + (piece.barCount === undefined ? 3 : 0),
      sampleRate,
      files: new Map([[name, address]]),
    });
    return listenToTape(music, duration);
  },
};

/** @param seconds When the second round begins */
function listenToTape(music: AudioBuffer, seconds: number): TapeTest {
  const [left, right] = [music.getChannelData(0), music.getChannelData(1)];
  const middle = left.map((one, index) => (one + (right[index] ?? 0)) / 2);
  // It begins a breath after it was asked for.
  const seam = Math.round((0.05 + seconds) * sampleRate);
  const around = Math.round(0.002 * sampleRate);
  return {
    average: measureAverageLoudness(middle, sampleRate),
    peak: Math.max(findPeak(left), findPeak(right)),
    longestSilence: findLongestSilence(middle),
    jumpAtSeam: findLargestJump(left.slice(seam - around, seam + around)),
    largestJump: findLargestJump(left),
  };
}
