import { createRandom } from "../../../shared/random.ts";

/** A cellar with a low ceiling: the walls answer soon, and not for long. */
const roomSeconds = 1.15;
/** In seconds and volume, the first walls the sound comes back from. */
const walls = [
  [0.011, 0.5],
  [0.017, 0.42],
  [0.023, 0.38],
  [0.031, 0.3],
  [0.043, 0.24],
  [0.059, 0.18],
] as const;

/** What a room does with a single clap, on both sides a bit differently. */
export function recordClap(context: BaseAudioContext): AudioBuffer {
  const { sampleRate } = context;
  const length = Math.round(roomSeconds * sampleRate);
  const clap = context.createBuffer(2, length, sampleRate);
  for (const side of [0, 1]) {
    const samples = new Float32Array(length);
    const random = createRandom(99 + side);
    let dull = 0;
    const begin = Math.round(0.016 * sampleRate);
    for (let index = begin; index < length; index++) {
      const share = (index - begin) / (length - begin);
      // High parts are swallowed first, by coats and by cabbages.
      const kept = 0.35 + 0.55 * share;
      dull = kept * dull + (1 - kept) * (2 * random() - 1);
      const fadeIn = Math.min(1, (index - begin) / (0.03 * sampleRate));
      samples[index] = dull * fadeIn * 10 ** (-3 * share) * 0.9;
    }
    for (const [seconds, volume] of walls) {
      const shift = 1 + (side === 0 ? -0.08 : 0.08) * random();
      const index = Math.round(seconds * shift * sampleRate);
      const sign = random() < 0.5 ? -1 : 1;
      samples[index] = (samples[index] ?? 0) + sign * volume;
    }
    clap.copyToChannel(samples, side);
  }
  return clap;
}

/** Changes hardly anything, except that loud moments get warm instead of sharp. */
function createWarmth(): Float32Array<ArrayBuffer> {
  const size = 1025;
  const drive = 1.35;
  return Float32Array.from({ length: size }, (_, index) => {
    const input = (2 * index) / (size - 1) - 1;
    return Math.tanh(input * drive) / Math.tanh(drive);
  });
}

export interface Room {
  /** Straight to the ear */
  readonly direct: AudioNode;
  /** Only what comes back from the walls. */
  readonly walls: AudioNode;
}

/**
 * Where the band plays, and what makes a band out of those who play. All of them
 * hear the same walls, and whoever is loud pushes the others back a little.
 */
export function buildRoom(
  context: BaseAudioContext,
  output: AudioNode,
  clap: AudioBuffer,
): Room {
  const glue = context.createDynamicsCompressor();
  glue.threshold.value = -27;
  glue.knee.value = 14;
  glue.ratio.value = 3;
  glue.attack.value = 0.014;
  glue.release.value = 0.17;
  const warmth = context.createWaveShaper();
  warmth.curve = createWarmth();
  warmth.oversample = "2x";
  // The lowest octave only eats up room that the bass needs, and a bit of air
  // on top opens a curtain.
  const floor = context.createBiquadFilter();
  floor.type = "highpass";
  floor.frequency.value = 38;
  const air = context.createBiquadFilter();
  air.type = "highshelf";
  air.frequency.value = 5200;
  air.gain.value = 3.5;
  const direct = context.createGain();
  direct.connect(floor).connect(air).connect(glue);
  glue.connect(warmth).connect(output);

  const convolver = context.createConvolver();
  convolver.buffer = clap;
  const returned = context.createGain();
  returned.gain.value = 0.95;
  const thin = context.createBiquadFilter();
  thin.type = "highpass";
  thin.frequency.value = 220;
  thin.connect(convolver).connect(returned).connect(direct);
  return { direct, walls: thin };
}
