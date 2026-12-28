import type { Random } from "../../shared/random.ts";
import type { Studio, Target } from "./studio.ts";

/** How a string is made, and how somebody plucks or hits it. */
export interface Pluck {
  readonly at?: number;
  /** In hertz */
  readonly pitch: number;
  readonly seconds: number;
  readonly volume?: number;
  readonly into?: Target;
  /** Until the lowest part of it is gone, if nobody stops it. */
  readonly ring: number;
  /** Everything above this many hertz is gone after so many seconds. */
  readonly dull: readonly [hertz: number, seconds: number];
  /** Where it is plucked, from 0, right at the bridge, to 0.5, in the middle. */
  readonly place: number;
  /** In hertz. A plectrum is hard, a thumb is not. */
  readonly hardness: number;
  /** How much of the beginning is only noise, from 0 to 1. */
  readonly scratch?: number;
  /** Several strings for the same note, and how far they are apart, in cents. */
  readonly strings?: number;
  readonly spread?: number;
}

/**
 * A string as a wave that runs back and forth, and loses a bit of its brightness
 * every time (Karplus and Strong, 1983). No oscillator sounds like that, because
 * every note ends duller than it began, and no two of them are the same.
 */
export function pluckString(studio: Studio, pluck: Pluck): void {
  const { at, pitch, seconds, volume = 1, into } = pluck;
  const { strings = 2, spread = 1.5 } = pluck;
  const { random } = studio;
  const { sampleRate } = studio.context;
  const samples = new Float32Array(Math.ceil(seconds * sampleRate));
  for (let string = 0; string < strings; string++) {
    const side = strings > 1 ? (2 * string) / (strings - 1) - 1 : 0;
    const cents = side * spread + (random() - 0.5) * 0.6;
    // Never quite as long as the others, so that a note seems to breathe.
    const ring = pluck.ring * (1 - 0.35 * random());
    const tuned = { ...pluck, ring, pitch: pitch * 2 ** (cents / 1200) };
    addString(samples, tuned, sampleRate, random);
  }
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak === 0) return;
  for (let index = 0; index < samples.length; index++) {
    samples[index] = (samples[index] ?? 0) / peak;
  }
  studio.replay(samples, {
    ...(at !== undefined && { at }),
    volume: [
      [0, volume],
      [seconds * 0.85, volume],
      [seconds, 0],
    ],
    ...(into && { into }),
  });
}

function addString(
  samples: Float32Array,
  {
    pitch,
    ring,
    dull: [hertz, seconds],
    place,
    hardness,
    scratch = 0.2,
  }: Pluck,
  sampleRate: number,
  random: Random,
): void {
  // How much of the last sample stays in the next one, so that the wave gets as
  // dull as it should within the wanted time.
  const loss = 10 ** (-3 / (pitch * seconds));
  const turn = (2 * Math.PI * Math.min(hertz, sampleRate * 0.4)) / sampleRate;
  const strength = (1 / loss ** 2 - 1) / (2 * (1 - Math.cos(turn)));
  const fresh = (-1 + Math.sqrt(1 + 4 * strength)) / (2 * strength);
  const kept = 1 - fresh;
  const decay = Math.min(0.9999, 10 ** (-3 / (pitch * ring)));

  // Both the filter and the fraction of a sample make the way longer.
  const way = sampleRate / pitch - kept / fresh;
  const length = Math.max(2, Math.floor(way - 0.3));
  const rest = way - length;
  const bend = (1 - rest) / (1 + rest);

  const line = excite(length, { place, hardness, scratch }, sampleRate, random);
  let [last, lastIn, lastOut] = [0, 0, 0];
  for (let index = 0; index < samples.length; index++) {
    const slot = index % length;
    const sample = line[slot] ?? 0;
    samples[index] = (samples[index] ?? 0) + sample;
    last = kept * last + fresh * sample;
    // An allpass, which only delays by the fraction that is missing.
    const out = bend * last + lastIn - bend * lastOut;
    lastIn = last;
    lastOut = out;
    line[slot] = out * decay;
  }
}

/** The bent string in the moment in which somebody lets go of it. */
function excite(
  length: number,
  {
    place,
    hardness,
    scratch,
  }: Required<Pick<Pluck, "place" | "hardness" | "scratch">>,
  sampleRate: number,
  random: Random,
): Float32Array {
  const line = new Float32Array(length);
  const corner = Math.max(1, place * length);
  const softness = Math.exp((-2 * Math.PI * hardness) / sampleRate);
  let sum = 0;
  for (let index = 0; index < length; index++) {
    const slope = index < corner ? 1 / corner : -1 / (length - corner);
    const noise = 2 * random() - 1;
    line[index] = slope * corner * (1 - scratch) + noise * scratch;
    sum += line[index] ?? 0;
  }
  let smooth = 0;
  // Twice around, so that the beginning fits the end.
  for (let index = 0; index < 2 * length; index++) {
    const slot = index % length;
    const sample = (line[slot] ?? 0) - (index < length ? sum / length : 0);
    smooth = softness * smooth + (1 - softness) * sample;
    line[slot] = index < length ? sample : smooth;
  }
  return line;
}
