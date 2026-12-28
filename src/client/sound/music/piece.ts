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
}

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
  /** In beats per minute. Stays the same within a bar. */
  tempoAt(bar: number): number;
  harmonyAt(bar: number): Harmony;
  compose(bar: number): readonly Note[];
}
