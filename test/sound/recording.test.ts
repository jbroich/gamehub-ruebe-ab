import { describe, expect, test } from "vitest";
import { levels, type SoundDesign } from "../../src/client/sound/design.ts";
import { measureLoudness } from "../../src/client/sound/loudness.ts";
import { finish, highestPeak } from "../../src/client/sound/recording.ts";
import { createRandom } from "../../src/shared/random.ts";

const sampleRate = 44_100;

const createDesign = (changes: Partial<SoundDesign>): SoundDesign => ({
  name: "test",
  seconds: 1,
  level: "EVENT",
  build() {},
  ...changes,
});

const createSine = (seconds: number, frequency: number, volume: number) =>
  Float32Array.from(
    { length: seconds * sampleRate },
    (_, index) =>
      volume * Math.sin((2 * Math.PI * frequency * index) / sampleRate),
  );

test("the meter shows what every other meter shows", () => {
  // The standard says so: a full sine at 997 Hz has -3.01 LUFS.
  const sine = createSine(2, 997, 1);
  expect(measureLoudness(sine, sampleRate)).toBeCloseTo(-3.01, 1);
  // Low sounds are heard less.
  const low = measureLoudness(createSine(2, 40, 1), sampleRate);
  expect(low).toBeLessThan(-5);
  expect(measureLoudness(new Float32Array(500), sampleRate)).toBe(-Infinity);
});

describe("a finished recording", () => {
  test("is as loud as its level says, however it was built", () => {
    for (const volume of [0.01, 0.3, 5]) {
      const design = createDesign({ level: "EVENT" });
      const samples = finish(createSine(1, 440, volume), design, sampleRate);
      expect(measureLoudness(samples, sampleRate)).toBeCloseTo(levels.EVENT, 1);
    }
  });

  test("never gets too high, even if it stays quieter than wanted", () => {
    // A single click has a high peak and next to nothing behind it.
    const click = new Float32Array(sampleRate);
    click[4000] = 0.5;
    const design = createDesign({ level: "SIGNAL" });
    const samples = finish(click, design, sampleRate);
    expect(Math.max(...samples)).toBeCloseTo(highestPeak);
  });

  test("starts and ends with silence", () => {
    const samples = finish(
      createSine(1, 441.3, 1).map((sample) => sample + 0.5),
      createDesign({}),
      sampleRate,
    );
    expect(samples[0]).toBe(0);
    expect(samples.at(-1)).toBeCloseTo(0);
  });

  test("silence stays silence", () => {
    const samples = finish(
      new Float32Array(sampleRate),
      createDesign({}),
      sampleRate,
    );
    expect(samples.every((sample) => sample === 0)).toBe(true);
  });
});

describe("a loop", () => {
  const design = createDesign({ isLoop: true, seconds: 1 });

  test("of noise goes on as if there was no seam", () => {
    const random = createRandom(3);
    let last = 0;
    // Slow noise, in which every jump would stand out.
    const recorded = Float32Array.from({ length: 1.25 * sampleRate }, () => {
      last += (random() * 2 - 1 - last) * 0.05;
      return last;
    });
    const samples = finish(recorded, design, sampleRate);
    expect(samples).toHaveLength(sampleRate);
    let usual = 0;
    for (let index = 1; index < samples.length; index++) {
      const jump = Math.abs((samples[index] ?? 0) - (samples[index - 1] ?? 0));
      usual = Math.max(usual, jump);
    }
    const seam = Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 0));
    expect(seam).toBeLessThanOrEqual(usual);
  });

  test("of a note does not swell at the seam", () => {
    const samples = finish(createSine(1.25, 440, 0.5), design, sampleRate);
    const slices = Array.from({ length: 10 }, (_, slice) => {
      const part = samples.subarray(
        slice * 0.1 * sampleRate,
        (slice + 1) * 0.1 * sampleRate,
      );
      return Math.max(...part);
    });
    expect(Math.max(...slices) / Math.min(...slices)).toBeLessThan(1.02);
  });
});
