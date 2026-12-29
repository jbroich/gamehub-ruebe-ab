import { type SoundDesign, levels } from "./design.ts";
import { measureLoudness } from "./loudness.ts";
import { Studio } from "./studio.ts";

/** So much longer is a loop recorded, to lead its end over to its beginning. */
export const seamSeconds = 0.25;
/** Everything starts and ends with silence, otherwise the speakers click. */
const fadeInSeconds = 0.001;
const fadeOutSeconds = 0.012;
/** The highest a sample may get. What several sounds add up to comes on top. */
export const highestPeak = 0.89;

/** What a design sounds like: numbers between -1 and 1. */
export type Samples = Float32Array<ArrayBuffer>;

/**
 * Turns a design into something that can be played. Needs no permission of the
 * player, because nobody hears it yet.
 */
export async function record(
  design: SoundDesign,
  sampleRate: number,
): Promise<Samples> {
  const seconds = design.seconds + (design.isLoop ? seamSeconds : 0);
  const length = Math.ceil(seconds * sampleRate);
  const context = new OfflineAudioContext(1, length, sampleRate);
  design.build(new Studio(context, { seconds, seed: seedOf(design.name) }));
  const recorded = await context.startRendering();
  return finish(recorded.getChannelData(0), design, sampleRate);
}

/** Takes away whatever would click, and brings it to its level. */
export function finish(
  recorded: Samples,
  { seconds, level, isLoop = false }: SoundDesign,
  sampleRate: number,
): Samples {
  const samples = isLoop
    ? closeLoop(recorded, Math.round(seconds * sampleRate))
    : recorded.slice();
  if (!isLoop) fadeEnds(samples, sampleRate);
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak === 0) return samples;
  const missing = levels[level] - measureLoudness(samples, sampleRate);
  const gain = Math.min(10 ** (missing / 20), highestPeak / peak);
  for (let index = 0; index < samples.length; index++) {
    samples[index] = (samples[index] ?? 0) * gain;
  }
  return samples;
}

/**
 * What comes after the end of the round fades out while the beginning fades in.
 * So the first sample follows the last one as if it had never stopped.
 */
function closeLoop(recorded: Samples, length: number): Samples {
  const samples = recorded.slice(0, length);
  const seam = Math.min(recorded.length - length, length);
  const likeness = compare(recorded, length, seam);
  for (let index = 0; index < seam; index++) {
    const angle = ((index / seam) * Math.PI) / 2;
    const [rising, falling] = [Math.sin(angle), Math.cos(angle)];
    const mixed =
      (recorded[index] ?? 0) * rising +
      (recorded[length + index] ?? 0) * falling;
    // Noise adds up to less than the same note twice. Without this, one of them
    // would swell at every round.
    samples[index] = mixed / Math.sqrt(1 + 2 * rising * falling * likeness);
  }
  return samples;
}

/** From 0, nothing in common, to 1, the same all over again. */
function compare(recorded: Samples, length: number, seam: number): number {
  let [product, fresh, old] = [0, 0, 0];
  for (let index = 0; index < seam; index++) {
    const one = recorded[index] ?? 0;
    const other = recorded[length + index] ?? 0;
    product += one * other;
    fresh += one * one;
    old += other * other;
  }
  return Math.max(0, product / Math.sqrt(fresh * old || 1));
}

function fadeEnds(samples: Samples, sampleRate: number): void {
  const fadeIn = Math.round(fadeInSeconds * sampleRate);
  const fadeOut = Math.round(fadeOutSeconds * sampleRate);
  const last = samples.length - 1;
  for (let index = 0; index < fadeIn; index++) {
    samples[index] = ((samples[index] ?? 0) * index) / fadeIn;
  }
  for (let index = 0; index < fadeOut; index++) {
    samples[last - index] = ((samples[last - index] ?? 0) * index) / fadeOut;
  }
}

/** Every design has its own random numbers, and always the same ones. */
function seedOf(name: string): number {
  let seed = 17;
  for (const letter of name) seed = Math.imul(seed, 31) + letter.charCodeAt(0);
  return seed;
}
