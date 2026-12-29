import type { Instrument } from "./instrument.ts";

/** One note of one instrument. */
export interface Note {
  /** In beats after the beginning of its bar. */
  readonly at: number;
  /** How many beats it is held. Percussion rings as long as it wants to. */
  readonly beats: number;
  readonly instrument: Instrument;
  /** The pitch by the numbers of MIDI, 60 is the middle C. */
  readonly pitch: number;
  /** 1 is the usual one. */
  readonly volume: number;
  /**
   * How hard it is hit or blown, from 0 to 1. Not only the volume depends on it:
   * soft notes are duller. Usually 0.8.
   */
  readonly force?: number;
  /** Begins so many notes above or below, and slides from there. */
  readonly slide?: number;
}

/**
 * How much is at stake: nobody has begun yet, the game is running, or there are
 * only seconds left.
 */
export type Urgency = "WAITING" | "PLAYING" | "URGENT";

/** Which notes belong to a bar, as numbers from 0 to 11, starting with C. */
export interface Harmony {
  readonly name: string;
  readonly root: number;
  readonly chord: readonly number[];
  /** Everything that fits in between, including the chord. */
  readonly scale: readonly number[];
}

/**
 * Music as rules instead of a recording. The same bar always has the same notes,
 * but no bar has to be like another one.
 */
export interface Piece {
  readonly name: string;
  /** Everybody who plays along. They are recorded before the piece begins. */
  readonly instruments: readonly Instrument[];
  readonly beatsPerBar: number;
  /** Missing for pieces that never end. */
  readonly barCount?: number;
  /** Brings it to the same loudness as all others, see `sound.spec.ts`. */
  readonly level?: number;
  /** The same for a recording, if it has to be quieter or louder than all others. */
  readonly tapeLevel?: number;
  /** In seconds, where a recording begins if there is no time for all of it. */
  readonly tapeFrom?: number;
  /** In beats per minute. Stays the same within a bar. */
  tempoAt(bar: number, urgency?: Urgency): number;
  harmonyAt(bar: number, urgency?: Urgency): Harmony;
  /** In the last seconds, bars are counted from 0 again, so begin with the best. */
  compose(bar: number, urgency?: Urgency): readonly Note[];
}
