import { measureAverageLoudness } from "../loudness.ts";

/** Music that somebody has recorded elsewhere, ready to be played. */
export interface Tape {
  readonly buffer: AudioBuffer;
  /** Where the round begins and ends, in seconds. */
  readonly from: number;
  readonly until: number;
  /** Brings it to the loudness of everything else. */
  readonly level: number;
}

/** As loud as every written piece is, in LUFS. See `sound.spec.ts`. */
export const musicLoudness = -19;
/** Two minutes of music take 40 megabytes once they are unpacked. */
const mostTapes = 2;
/** Files of the kind MP3 often begin and end with a moment of nothing. */
const longestPadding = 0.07;
const silence = 1e-4;
/** So much of a file says enough about how loud it is. */
const measuredSeconds = 40;
/** No sample may get above this, or it would distort. */
const highestPeak = 0.89;

/** Loads files with music when they are needed, and forgets the oldest ones. */
export class Tapes {
  readonly #context: BaseAudioContext;
  readonly #fetchFile: (address: string) => Promise<ArrayBuffer>;
  /** By the address, the one that was used last at the end. */
  readonly #tapes = new Map<string, Promise<Tape | undefined>>();

  constructor(
    context: BaseAudioContext,
    fetchFile: (address: string) => Promise<ArrayBuffer> = download,
  ) {
    this.#context = context;
    this.#fetchFile = fetchFile;
  }

  /** @returns nothing if it cannot be played. Then there is always the band. */
  load(address: string): Promise<Tape | undefined> {
    const tape = this.#tapes.get(address) ?? this.#open(address);
    this.#tapes.delete(address);
    this.#tapes.set(address, tape);
    for (const oldest of this.#tapes.keys()) {
      if (this.#tapes.size <= mostTapes) break;
      this.#tapes.delete(oldest);
    }
    return tape;
  }

  async #open(address: string): Promise<Tape | undefined> {
    try {
      const file = await this.#fetchFile(address);
      return measureTape(await this.#context.decodeAudioData(file));
    } catch (error) {
      console.warn(`The music in ${address} cannot be played`, error);
      return undefined;
    }
  }
}

async function download(address: string): Promise<ArrayBuffer> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`The server says ${response.status}`);
  return response.arrayBuffer();
}

/** Finds out where the music begins and ends, and how loud it is. */
export function measureTape(buffer: AudioBuffer): Tape {
  const { sampleRate, length, numberOfChannels } = buffer;
  const channels = Array.from({ length: numberOfChannels }, (_, channel) =>
    buffer.getChannelData(channel),
  );
  const isSilent = (index: number) =>
    channels.every((samples) => Math.abs(samples[index] ?? 0) < silence);
  const longest = Math.round(longestPadding * sampleRate);
  let from = 0;
  while (from < longest && isSilent(from)) from++;
  let until = length;
  while (length - until < longest && isSilent(until - 1)) until--;
  // More nothing than that is a pause, and it belongs to the music.
  if (from === longest) from = 0;
  if (length - until === longest) until = length;

  const measured = Math.min(until - from, measuredSeconds * sampleRate);
  const start = from + Math.floor((until - from - measured) / 2);
  const middle = new Float32Array(measured);
  let peak = 0;
  for (const samples of channels) {
    for (let index = 0; index < measured; index++) {
      const sample = samples[start + index] ?? 0;
      peak = Math.max(peak, Math.abs(sample));
      middle[index] = (middle[index] ?? 0) + sample / numberOfChannels;
    }
  }
  const missing = musicLoudness - measureAverageLoudness(middle, sampleRate);
  const level = 10 ** (missing / 20);
  return {
    buffer,
    from: from / sampleRate,
    until: until / sampleRate,
    level: peak > 0 ? Math.min(level, highestPeak / peak) : 0,
  };
}
