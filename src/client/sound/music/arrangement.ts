import { createRandom, type Random } from "../../../shared/random.ts";
import {
  accordion,
  anvil,
  barrel,
  bass,
  broom,
  chain,
  claps,
  crash,
  crate,
  guitar,
  horn,
  knuckles,
  lid,
  lids,
  openLids,
  piano,
  pipe,
  whistle,
} from "./instruments.ts";
import type { Instrument } from "./instrument.ts";
import { findAbove, type PhraseNote, readRhythm, swing } from "./notation.ts";
import type { Harmony, Note } from "./piece.ts";

/** How loud everybody is in the mix. All recordings are equally loud. */
const mix = new Map<Instrument, number>([
  [barrel, 0.95],
  [crate, 0.78],
  [broom, 0.5],
  [lids, 0.3],
  [openLids, 0.3],
  [crash, 0.36],
  [claps, 0.5],
  [lid, 0.5],
  [knuckles, 0.46],
  [chain, 0.3],
  [pipe, 0.34],
  [anvil, 0.36],
]);

/**
 * In seconds, who is a bit behind the beat and who pushes. A band that is exactly
 * together sounds like nobody at all.
 */
const lateness = new Map<Instrument, number>([
  [lids, -0.003],
  [bass, 0.004],
  [crate, 0.009],
  [claps, 0.012],
  [piano, 0.004],
  [guitar, 0.006],
  [horn, 0.008],
  [accordion, 0.01],
  [whistle, 0.014],
]);

export interface Groove {
  /** In beats per minute, to know how long a moment is. */
  readonly tempo: number;
  /** Where the second one of two notes comes, 0.5 is straight. */
  readonly swing?: number;
  /** Of both of them together: 1 for eighths, 0.5 for sixteenths. */
  readonly swingLength?: number;
}

/** Collects what is played in a bar. */
export class Bar {
  readonly notes: Note[] = [];
  readonly random: Random;
  readonly #groove: Groove;

  /** @param number The same one always has the same little mistakes. */
  constructor(number: number, groove: Groove = { tempo: 120 }) {
    this.random = createRandom(number * 7919 + 13);
    this.#groove = groove;
  }

  /** Nobody of them plays like a machine. */
  #add(note: Note): void {
    const { tempo, swing: share = 0.5, swingLength = 1 } = this.#groove;
    const late = lateness.get(note.instrument) ?? 0;
    // Two dice instead of one: most notes are nearly right.
    const slip = (this.random() + this.random() - 1) * 0.007;
    const at =
      swing(note.at, share, swingLength) + ((late + slip) * tempo) / 60;
    const volume = note.volume * (0.92 + 0.16 * this.random());
    this.notes.push({ ...note, at: Math.max(0, at), volume });
  }

  /** Percussion, see `readRhythm`. */
  beat(instrument: Instrument, rhythm: string, volume = 1, beats = 4): void {
    const level = (mix.get(instrument) ?? 1) * volume;
    for (const { at, volume: accent } of readRhythm(rhythm, beats)) {
      this.#add({
        at,
        beats: 0,
        instrument,
        pitch: 60,
        volume: accent * level,
        force: 0.25 + 0.6 * accent,
      });
    }
  }

  /** Barrels of different sizes: from `1`, the smallest one, to `4`. */
  toms(instrument: Instrument, rhythm: string, volume = 0.8, beats = 4): void {
    const [lowest, highest] = instrument.range;
    [...rhythm].forEach((sign, index) => {
      const size = Number(sign);
      if (!size) return;
      this.#add({
        at: (index * beats) / rhythm.length,
        beats: 0,
        instrument,
        pitch: Math.round(highest - ((size - 1) * (highest - lowest)) / 3),
        volume,
      });
    });
  }

  /**
   * @param shift Moves all of it up by so many notes.
   * @param length Of what is written, how much is held. Short is cheeky.
   */
  melody(
    instrument: Instrument,
    phrase: readonly PhraseNote[],
    {
      volume,
      shift = 0,
      length = 0.94,
    }: { volume: number; shift?: number; length?: number },
  ): void {
    const highest = Math.max(...phrase.map(({ pitch }) => pitch));
    for (const [index, { at, beats, pitch }] of phrase.entries()) {
      const before = phrase[index - 1];
      const isConnected = before && before.at + before.beats === at;
      const step = before ? before.pitch - pitch : 0;
      // The top and the first beat want to be heard, the rest leads there.
      const accent =
        (at === 0 ? 0.08 : 0) + (pitch === highest ? 0.1 : 0) - 0.06;
      const slides = isConnected && beats >= 1 && Math.abs(step) <= 4;
      this.#add({
        at,
        beats: beats * length,
        instrument,
        pitch: fitInto(instrument, pitch + shift),
        volume: volume * (1 + accent),
        force: 0.8 + accent,
        ...(slides && step !== 0 && { slide: Math.sign(step) * 0.6 }),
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
    beats = 4,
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
    const eighth = beats / signs.length;
    for (const [index, sign] of signs.entries()) {
      const pitch = pitches[sign];
      if (pitch === undefined) continue;
      let length = 1;
      while (signs[index + length] === ".") length++;
      this.#add({
        at: index * eighth,
        beats: length * eighth * 0.86,
        instrument: bass,
        pitch: fitInto(bass, pitch),
        volume: volume * (index === 0 ? 1.08 : 1),
        force: index % 4 === 0 ? 0.85 : 0.72,
      });
    }
  }

  /**
   * What fills the middle, so quietly that nobody notices it: the notes that make
   * the difference between two chords, held for almost the whole bar.
   */
  pad(
    instrument: Instrument,
    { chord }: Harmony,
    {
      volume,
      around,
      beats = 3.7,
    }: { volume: number; around: number; beats?: number },
  ): void {
    const [root = 0, third = root, fifth = root, seventh] = chord;
    for (const name of [third, seventh ?? fifth]) {
      this.#add({
        at: 0,
        beats,
        instrument,
        pitch: fitInto(instrument, findAbove(name, around - 5)),
        volume,
        force: 0.55,
      });
    }
  }

  /** Short chords, between the notes of the bass. */
  chords(
    instrument: Instrument,
    rhythm: string,
    { chord }: Harmony,
    {
      volume,
      around = 62,
      length = 0.24,
      beats = 4,
      /** In seconds, from one string to the next. */
      strum = 0,
    }: {
      volume: number;
      around?: number;
      length?: number;
      beats?: number;
      strum?: number;
    },
  ): void {
    const { tempo } = this.#groove;
    // All of them close together, whatever the chord is, so nobody has to jump.
    const pitches = chord
      .slice(chord.length > 3 ? 1 : 0)
      .map((name) => findAbove(name, around - 5))
      .toSorted((one, other) => one - other);
    for (const [hit, { at, volume: accent }] of readRhythm(
      rhythm,
      beats,
    ).entries()) {
      for (const [index, pitch] of pitches.entries()) {
        const string = hit % 2 ? pitches.length - 1 - index : index;
        this.#add({
          at: at + (string * strum * tempo) / 60,
          beats: length,
          instrument,
          pitch: fitInto(instrument, pitch),
          volume: accent * volume,
          force: 0.35 + 0.45 * accent,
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
