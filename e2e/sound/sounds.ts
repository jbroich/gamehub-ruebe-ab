/**
 * Records and measures the sounds of the game, for `sound.spec.ts` and
 * `render-sounds.ts`. Nothing of it needs a sound card.
 */
import type { Level } from "../../src/client/sound/design.ts";
import {
  measureAverageLoudness,
  measureLoudness,
} from "../../src/client/sound/loudness.ts";
import { record, type Samples } from "../../src/client/sound/recording.ts";
import { connectLimiter, toGain } from "../../src/client/sound/mixer.ts";
import { closing } from "../../src/client/sound/music/closing.ts";
import { market } from "../../src/client/sound/music/market.ts";
import type { Piece } from "../../src/client/sound/music/piece.ts";
import { track, trackWaiting } from "../../src/client/sound/music/track.ts";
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
      /** As the content of a file, in base 64. */
      encode: (name: string) => Promise<string>;
      draw: (name: string, width: number, height: number) => Promise<string>;
      /** Plays several sounds, each at its time, as one file in base 64. */
      mix: (cues: readonly MixCue[], seconds: number) => Promise<Mix>;
      /**
       * Plays music from a bar on, and measures it.
       * @param soloist Leaves out everybody else, to compare who is how loud.
       */
      perform: (
        piece: string,
        fromBar: number,
        seconds: number,
        soloist?: string,
      ) => Promise<Performance>;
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
const pieces = [market, track, trackWaiting, closing];
const recordings = new Map<string, Promise<Samples>>();

function findEntry(name: string) {
  const entry = catalog.find(({ design }) => design.name === name);
  if (!entry) throw new Error(`There is no sound ${name}`);
  return entry;
}

function find(name: string): Promise<Samples> {
  const known = recordings.get(name);
  if (known) return known;
  const recording = record(findEntry(name).design, sampleRate);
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
  names: () => catalog.map(({ design }) => design.name),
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
  async perform(name, fromBar, seconds, soloist) {
    const whole = pieces.find((one) => one.name === name);
    if (!whole) throw new Error(`There is no piece ${name}`);
    const piece: Piece = {
      ...whole,
      compose: (bar) =>
        whole
          .compose(bar)
          .filter(({ instrument }) => !soloist || instrument.name === soloist),
    };
    const music = await renderPiece(piece, { fromBar, seconds, sampleRate });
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
};
