import { createRandom, type Random } from "../../../shared/random.ts";
import {
  accordion,
  barrel,
  bass,
  chain,
  crate,
  knuckles,
  lid,
  pipe,
} from "./instruments.ts";
import type { Instrument } from "./instrument.ts";
import { findAbove, type PhraseNote, readRhythm } from "./notation.ts";
import type { Harmony, Note } from "./piece.ts";

/** How loud everybody is in the mix. All recordings are equally loud. */
const mix = new Map<Instrument, number>([
  [barrel, 0.8],
  [lid, 0.6],
  [crate, 0.62],
  [knuckles, 0.6],
  [chain, 0.42],
  [pipe, 0.4],
]);

/** Collects what is played in a bar. */
export class Bar {
  readonly notes: Note[] = [];
  readonly random: Random;

  /** @param number The same one always has the same little mistakes. */
  constructor(number: number) {
    this.random = createRandom(number * 7919 + 13);
  }

  /** Nobody of them plays like a machine. */
  #add(note: Note): void {
    const late = this.random() * 0.018;
    const volume = note.volume * (0.9 + 0.2 * this.random());
    this.notes.push({ ...note, at: note.at + late, volume });
  }

  /** Percussion, see `readRhythm`. */
  beat(instrument: Instrument, rhythm: string, volume = 1, beats = 4): void {
    const level = (mix.get(instrument) ?? 1) * volume;
    for (const hit of readRhythm(rhythm, beats)) {
      this.#add({
        at: hit.at,
        beats: 0,
        instrument,
        pitch: 60,
        volume: hit.volume * level,
      });
    }
  }

  /** @param shift Moves all of it up by so many notes. */
  melody(
    instrument: Instrument,
    phrase: readonly PhraseNote[],
    { volume, shift = 0 }: { volume: number; shift?: number },
  ): void {
    for (const { at, beats, pitch } of phrase) {
      this.#add({
        at,
        // A little air between two notes, longer ones may touch each other.
        beats: beats * 0.92,
        instrument,
        pitch: fitInto(instrument, pitch + shift),
        volume,
      });
    }
  }

  /**
   * The bass, with a sign for every eighth: `R` is the root, `5` the fifth, `3`
   * the third, `8` the root above, and `L` leads to the next root.
   */
  bass(
    line: string,
    { root, chord }: Harmony,
    next: Harmony,
    volume = 0.8,
  ): void {
    const lowest = bass.range[0];
    const low = findAbove(root, lowest);
    const [, third = root, fifth = root] = chord;
    const pitches: Readonly<Record<string, number>> = {
      R: low,
      "8": low + 12 <= bass.range[1] ? low + 12 : low,
      "3": findAbove(third, low),
      "5": findAbove(fifth, low) - (low >= lowest + 7 ? 12 : 0),
      L: findAbove(next.root, lowest) + (next.root === root ? 11 : -1),
    };
    const signs = [...line];
    for (const [index, sign] of signs.entries()) {
      const pitch = pitches[sign];
      if (pitch === undefined) continue;
      let length = 1;
      while (signs[index + length] === ".") length++;
      this.#add({
        at: index * 0.5,
        beats: length * 0.5 * 0.88,
        instrument: bass,
        pitch: fitInto(bass, pitch),
        volume,
      });
    }
  }

  /** Root and fifth, held for almost the whole bar. */
  drone(instrument: Instrument, { chord }: Harmony, volume: number): void {
    const [root = 0, , fifth = root] = chord;
    for (const name of [root, fifth]) {
      this.#add({
        at: 0,
        beats: 3.3,
        instrument,
        pitch: findAbove(name, instrument.range[0]),
        volume,
      });
    }
  }

  /** Short chords of the accordion, between the notes of the bass. */
  chords(rhythm: string, { chord }: Harmony, volume = 0.2, beats = 4): void {
    for (const { at, volume: accent } of readRhythm(rhythm, beats)) {
      for (const name of chord.slice(-3)) {
        this.#add({
          at,
          beats: 0.24,
          instrument: accordion,
          // All of them close together, whatever the chord is.
          pitch: findAbove(name, 57),
          volume: accent * volume,
        });
      }
    }
  }
}

/** Whoever cannot reach a note plays it in another octave. */
function fitInto({ range }: Instrument, pitch: number): number {
  const [lowest, highest] = range;
  let fitting = pitch;
  while (fitting > highest) fitting -= 12;
  while (fitting < lowest) fitting += 12;
  return fitting;
}
