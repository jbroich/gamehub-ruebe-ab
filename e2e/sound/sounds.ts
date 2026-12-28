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
  /** How loud the last 30 ms are, compared to the loudest ones. */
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
    };
  }
}

const sampleRate = 44_100;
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
    const start = envelope.findIndex((value) => value > loudest / 10);
    const rest = Math.max(...envelope.slice(-15)) / loudest;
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
};
