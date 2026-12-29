import type { SoundDesign } from "./design.ts";
import { type Take, takes } from "./effects/takes.ts";
import { finish, record, type Samples, seamSeconds } from "./recording.ts";

/**
 * How much longer than its design a take may be. The scenes are made for the
 * designs, and whatever goes on for longer sounds late.
 */
const longestStretch = 1.5;
/** This share of a take fades out, because it may be cut off anywhere. */
const fadingShare = 0.25;
/** Compared to the loudest sample. Whatever is quieter before it is nothing. */
const silentShare = 0.03;

/** What somebody has recorded for a design, or else the design itself. */
export async function recordOrLoad(
  design: SoundDesign,
  sampleRate: number,
): Promise<readonly Samples[]> {
  const take = takes.get(design.name);
  if (take) {
    try {
      return await loadTake(design, take, sampleRate);
    } catch (error) {
      console.warn(`The recording of ${design.name} cannot be played`, error);
    }
  }
  return [await record(design, sampleRate)];
}

/** @returns All versions of a take, in place of the design. */
export function loadTake(
  design: SoundDesign,
  { addresses, pitch }: Take,
  sampleRate: number,
): Promise<readonly Samples[]> {
  return Promise.all(
    addresses.map(async (address) => {
      const response = await fetch(address);
      if (!response.ok) throw new Error(`The server says ${response.status}`);
      const context = new OfflineAudioContext(1, 1, sampleRate);
      const file = await context.decodeAudioData(await response.arrayBuffer());
      return fitTake(design, file, pitch, sampleRate);
    }),
  );
}

/** Cuts a file to what the design needs, and brings it to the same loudness. */
async function fitTake(
  design: SoundDesign,
  file: AudioBuffer,
  pitch: number,
  sampleRate: number,
): Promise<Samples> {
  const from = findBeginning(file.getChannelData(0)) / file.sampleRate;
  const available = (file.duration - from) / pitch;
  // The end of a loop is laid over its beginning.
  const seconds = design.isLoop
    ? available - seamSeconds
    : Math.min(available, design.seconds * longestStretch);
  const length = Math.floor(
    (seconds + (design.isLoop ? seamSeconds : 0)) * sampleRate,
  );
  const context = new OfflineAudioContext(1, length, sampleRate);
  const source = context.createBufferSource();
  source.buffer = file;
  source.playbackRate.value = pitch;
  const gain = context.createGain();
  if (!design.isLoop) {
    gain.gain.setValueAtTime(1, seconds * (1 - fadingShare));
    gain.gain.linearRampToValueAtTime(0, seconds);
  }
  source.connect(gain).connect(context.destination);
  source.start(0, from);
  const recorded = await context.startRendering();
  return finish(recorded.getChannelData(0), { ...design, seconds }, sampleRate);
}

/** Whatever answers a key must not wait for the first sample. */
function findBeginning(samples: Float32Array): number {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak === 0) throw new Error("There is nothing in it");
  return samples.findIndex((sample) => Math.abs(sample) > silentShare * peak);
}
