import type { Harmony } from "./piece.ts";

// Melodies and rhythms as text, so that they can be read and changed by hand.

const steps: Readonly<Record<string, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};
const signs: Readonly<Record<string, number>> = { "": 0, "#": 1, b: -1 };

/** From `C4` to 60, with `#` and `b`. */
export function readPitch(name: string): number {
  const [, letter = "", sign = "", octave = ""] =
    /^([A-G])([#b]?)(\d)$/.exec(name) ?? [];
  const step = steps[letter];
  if (step === undefined) throw new Error(`${name} is no note`);
  return step + (signs[sign] ?? 0) + (Number(octave) + 1) * 12;
}

export interface PhraseNote {
  /** In beats after the beginning of the bar */
  readonly at: number;
  readonly beats: number;
  readonly pitch: number;
}

/** All melodies are written in eighths. */
const beatsPerSign = 0.5;

/**
 * Reads a melody, bar by bar: `D4 . - F4 | A4`. A point holds the note before
 * it, a line is a rest. Every sign is an eighth.
 */
export function readMelody(text: string): readonly (readonly PhraseNote[])[] {
  return text.split("|").map((bar) => {
    const notes: { at: number; beats: number; pitch: number }[] = [];
    let isHeld = false;
    for (const [index, sign] of bar.trim().split(/\s+/).entries()) {
      const last = notes.at(-1);
      if (sign === ".") {
        if (!last || !isHeld) throw new Error(`Nothing to hold in ${bar}`);
        last.beats += beatsPerSign;
        continue;
      }
      isHeld = sign !== "-";
      if (!isHeld) continue;
      const at = index * beatsPerSign;
      notes.push({ at, beats: beatsPerSign, pitch: readPitch(sign) });
    }
    return notes;
  });
}

export interface Hit {
  readonly at: number;
  readonly volume: number;
}

/** A `g` is a ghost note: nobody hears it, but everybody would miss it. */
const accents: Readonly<Record<string, number>> = {
  X: 1,
  x: 0.72,
  o: 0.45,
  g: 0.2,
};

/**
 * Reads a rhythm: `X.o.x.o.` from loud to quiet, a point is a rest.
 * @param beats How long all of it takes.
 */
export function readRhythm(text: string, beats = 4): readonly Hit[] {
  return [...text].flatMap((sign, index) => {
    const volume = accents[sign];
    if (volume === undefined && sign !== ".") {
      throw new Error(`${sign} is no accent`);
    }
    return volume ? [{ at: (index * beats) / text.length, volume }] : [];
  });
}

/** What a chord consists of, and what may lie between its notes. */
const kinds = {
  /** With both sevenths, as in most of the songs of a night market */
  m: { chord: [0, 3, 7], scale: [0, 2, 3, 5, 7, 8, 10, 11] },
  m6: { chord: [0, 3, 7, 9], scale: [0, 2, 3, 5, 7, 9, 10, 11] },
  m7: { chord: [0, 3, 7, 10], scale: [0, 2, 3, 5, 7, 8, 9, 10] },
  "": { chord: [0, 4, 7], scale: [0, 2, 4, 5, 7, 9, 11] },
  "6": { chord: [0, 4, 7, 9], scale: [0, 2, 4, 5, 7, 9, 11] },
  /** Built from nothing but small steps. It may lead anywhere. */
  o: { chord: [0, 3, 6, 9], scale: [0, 2, 3, 5, 6, 8, 9, 11] },
  /** Leads back to a minor chord, so its scale is rather dark. */
  "7": { chord: [0, 4, 7, 10], scale: [0, 1, 4, 5, 7, 8, 10] },
  /** Leads back to a major chord. */
  "9": { chord: [0, 4, 7, 10], scale: [0, 2, 4, 5, 7, 9, 10] },
} as const;

const wrap = (note: number) => ((note % 12) + 12) % 12;

/** Reads chords, one for every bar: `Dm Bb9 A7`. */
export function readChords(text: string): readonly Harmony[] {
  return text.split(/\s+/).map((name) => {
    const [, root = "", kind = ""] =
      /^([A-G][#b]?)(m6|m7|m|6|7|9|o|)$/.exec(name) ?? [];
    if (!root) throw new Error(`${name} is no chord`);
    const lowest = readPitch(`${root}0`);
    const { chord, scale } = kinds[kind as keyof typeof kinds];
    const move = (notes: readonly number[]) =>
      notes.map((note) => wrap(note + lowest));
    return {
      name,
      root: wrap(lowest),
      chord: move(chord),
      scale: move(scale),
    };
  });
}

/** The chord of a bar. After the last one, it starts all over again. */
export function findChord(chords: readonly Harmony[], bar: number): Harmony {
  const chord = chords[bar % chords.length];
  if (!chord) throw new RangeError(`Bar ${bar} has no chord`);
  return chord;
}

/** The same chord, so many notes higher. */
export function transpose(harmony: Harmony, distance: number): Harmony {
  const move = (notes: readonly number[]) =>
    notes.map((note) => wrap(note + distance));
  return {
    name: distance === 0 ? harmony.name : `${harmony.name}+${distance}`,
    root: wrap(harmony.root + distance),
    chord: move(harmony.chord),
    scale: move(harmony.scale),
  };
}

/** The lowest note of this name that is not below `lowest`. */
export function findAbove(name: number, lowest: number): number {
  return lowest + wrap(name - lowest);
}

/**
 * Lets every second note come late. At 0.5, it does not.
 * @param length Of two notes together, in beats: 1 for eighths, 0.5 for sixteenths.
 */
export function swing(at: number, share: number, length = 1): number {
  const first = Math.floor(at / length) * length;
  const rest = (at - first) / length;
  const late =
    rest < 0.5 ? rest * 2 * share : share + (rest - 0.5) * 2 * (1 - share);
  return first + late * length;
}
