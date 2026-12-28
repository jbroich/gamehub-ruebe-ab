import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Library } from "../../src/client/sound/library.ts";
import { Band } from "../../src/client/sound/music/band.ts";
import {
  measureTape,
  musicLoudness,
  Tapes,
} from "../../src/client/sound/music/tapes.ts";
import { chase } from "../../src/client/sound/music/chase.ts";
import { winning } from "../../src/client/sound/music/finale.ts";
import { measureAverageLoudness } from "../../src/client/sound/loudness.ts";
import { FakeAudioContext, recordSilence } from "./fake-audio.ts";

const sampleRate = 8000;

/** A tone of so many seconds, with nothing before and after it. */
function createBuffer({ seconds = 4, padding = 0, volume = 0.1 } = {}) {
  const silent = Math.round(padding * sampleRate);
  const length = Math.round(seconds * sampleRate) + 2 * silent;
  const samples = Float32Array.from({ length }, (_, index) =>
    index < silent || index >= length - silent
      ? 0
      : volume * Math.cos((2 * Math.PI * 440 * index) / sampleRate),
  );
  return {
    sampleRate,
    length,
    duration: length / sampleRate,
    numberOfChannels: 2,
    getChannelData: () => samples,
  } as unknown as AudioBuffer;
}

describe("a tape", () => {
  test("is as loud as everything else, however it was recorded", () => {
    for (const volume of [0.02, 0.1, 0.5]) {
      const { buffer, level } = measureTape(createBuffer({ volume }));
      const samples = buffer.getChannelData(0).map((sample) => sample * level);
      const loudness = measureAverageLoudness(samples, sampleRate);
      expect(loudness).toBeCloseTo(musicLoudness, 1);
    }
  });

  test("does not play the nothing around it", () => {
    const { from, until } = measureTape(createBuffer({ padding: 0.05 }));
    expect(from).toBeCloseTo(0.05, 2);
    expect(until).toBeCloseTo(4.05, 2);
    // That long, it is a pause, and somebody wanted it there.
    const paused = measureTape(createBuffer({ padding: 0.5 }));
    expect([paused.from, paused.until]).toEqual([0, 5]);
  });
});

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

function open(files: Readonly<Record<string, AudioBuffer | undefined>>) {
  const context = new FakeAudioContext();
  const decode = vi.fn(async (file: ArrayBuffer) => {
    const buffer = Object.values(files)[file.byteLength - 1];
    if (!buffer) throw new Error("This is no music");
    return buffer;
  });
  const audio = Object.assign(context.toContext(), { decodeAudioData: decode });
  const addresses = Object.keys(files);
  const load = vi.fn(
    async (address: string) => new ArrayBuffer(addresses.indexOf(address) + 1),
  );
  const band = new Band(
    audio,
    new Library(audio, recordSilence),
    audio.destination,
    {
      files: new Map(addresses.map((name) => [name, name])),
      tapes: new Tapes(audio, load),
    },
  );
  return { band, context, load };
}

describe("the band", () => {
  test("plays the tape, again and again", async () => {
    const { band, context } = open({ chase: createBuffer() });
    await band.play({ piece: chase, fromBar: 0 });
    expect(context.sources).toHaveLength(1);
    const [source] = context.sources;
    expect(source).toMatchObject({ loop: true, loopStart: 0, loopEnd: 4 });
    band.advance();
    expect(context.sources).toHaveLength(1);
    await band.play({});
    context.pass(3);
    expect(context.sources).toHaveLength(0);
  });

  test("only loads what is needed, and only once", async () => {
    const { band, load } = open({
      chase: createBuffer(),
      market: createBuffer(),
    });
    expect(load).not.toHaveBeenCalled();
    await band.play({ piece: chase, isWaiting: true });
    await band.play({ piece: chase, fromBar: 0 });
    expect(load.mock.calls).toEqual([["chase"]]);
  });

  test("gets urgent in the last ten seconds", async () => {
    const { band, context } = open({ chase: createBuffer() });
    await band.play({ piece: chase, fromBar: 0, seconds: 40 });
    const [source] = context.sources;
    expect(source?.playbackRate.valueAt(29)).toBe(1);
    expect(source?.playbackRate.valueAt(35)).toBeCloseTo(1.06, 3);
  });

  test("does not repeat what has an end", async () => {
    const { band, context } = open({ winning: createBuffer() });
    await band.play({ piece: winning, fromBar: 0 });
    expect(context.sources[0]?.loop).toBe(false);
  });

  test("plays itself if the tape is broken", async () => {
    const { band, context } = open({ chase: undefined });
    await band.play({ piece: chase, fromBar: 0 });
    expect(context.sources.length).toBeGreaterThan(3);
    expect(context.sources.every(({ loop }) => !loop)).toBe(true);
  });
});
