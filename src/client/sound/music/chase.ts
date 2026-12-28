import { Bar } from "./arrangement.ts";
import {
  accordion,
  barrel,
  bass,
  chain,
  claps,
  crash,
  crate,
  guitar,
  horn,
  knuckles,
  lids,
  openLids,
  toms,
  trumpet,
} from "./instruments.ts";
import { findChord, readChords, readMelody, transpose } from "./notation.ts";
import type { Harmony, Note, Piece, Urgency } from "./piece.ts";

// For everything that runs towards something and dodges: a twangy guitar, a bass
// that never stops, and brass that shouts from the side. The tune is the one of
// the street, with somebody right behind it.

const parts = {
  /** Only the riff, low and dangerous. */
  RIFF: {
    chords: readChords("Dm Dm Dm A7"),
    lead: readMelody(
      `D4 D4 A3 D4 F4 . E4 D4 | D4 D4 A3 D4 G4 . F4 E4 |
       D4 D4 A3 D4 F4 . E4 D4 | C#4 . E4 . A4 G4 E4 C#4`,
    ),
    shout: readMelody(
      `- - - - - - - - | - - - - - - - - |
       - - - - - - - - | - - - - A4 A4 - -`,
    ),
  },
  /** The tune, twice as fast as anybody can walk. */
  TUNE: {
    chords: readChords("Dm Dm A7 A7 Dm Gm A7 Dm"),
    lead: readMelody(
      `D5 - A4 D5 F5 . D5 F5 | A5 . F5 . D5 - - - |
       C#5 - A4 C#5 E5 . C#5 E5 | G5 . E5 . C#5 - - - |
       D5 - A4 D5 F5 . D5 F5 | G5 . Bb5 . G5 F5 Eb5 D5 |
       C#5 E5 A5 G5 E5 C#5 A4 C#5 | D5 . - - - - - -`,
    ),
    shout: readMelody(
      `- - - - - - - - | - - - - - D5 D5 F5 |
       - - - - - - - - | - - - - - C#5 C#5 E5 |
       - - - - - - - - | - - - - - - - - |
       - - - - - - - - | - - - - D5 D5 - -`,
    ),
  },
  /** The brass has seen what is coming. */
  SHOUT: {
    chords: readChords("Bb F Gm Dm Bb F E7 A7"),
    lead: readMelody(
      `D5 . . Bb4 F4 . Bb4 . | C5 . . A4 F4 . - - |
       Bb4 . . G4 D4 . G4 . | A4 . . F4 D4 . - - |
       D5 D5 - Bb4 D5 . F5 . | C5 C5 - A4 C5 . F5 . |
       B4 . D5 . E5 . G#5 . | A5 . . . G5 E5 C#5 A4`,
    ),
    shout: readMelody(
      `- - - - - - - - | - - - - - A4 C5 F5 |
       - - - - - - - - | - - - - - F4 A4 D5 |
       - - - - - - - - | - - - - - - - - |
       - - - - - - - - | - - - - - - - -`,
    ),
  },
  /** Everybody stumbles over the same barrels. */
  STUMBLE: {
    chords: readChords("Dm Dm Bb A7"),
    lead: readMelody(
      `D4 - - - F4 - - - | D4 - - - A3 - - - |
       D4 - - - F4 - - - | E4 - E4 - C#4 - A3 A3`,
    ),
    shout: readMelody(
      `- - - A4 - - A4 - | - - - A4 - - A4 - |
       - - - Bb4 - - Bb4 - | - - - A4 - A4 A4 A4`,
    ),
  },
} as const;
type PartName = keyof typeof parts;

const form: readonly PartName[] = [
  "RIFF",
  "TUNE",
  "SHOUT",
  "TUNE",
  "STUMBLE",
  "SHOUT",
  "TUNE",
];
const barsPerRound = form.reduce(
  (sum, name) => sum + parts[name].chords.length,
  0,
);

export interface ChasePlace {
  readonly name: PartName;
  /** Within the part */
  readonly position: number;
  /** How many parts there were before. */
  readonly part: number;
  readonly round: number;
}

export function findChasePlace(bar: number): ChasePlace {
  let position = bar % barsPerRound;
  const round = Math.floor(bar / barsPerRound);
  for (const [part, name] of form.entries()) {
    const { length } = parts[name].chords;
    if (position < length) return { name, position, part, round };
    position -= length;
  }
  throw new RangeError(`There is no bar ${bar}`);
}

/** In the last seconds, there is only the tune, eight bars of it. */
const findPart = (bar: number, urgency: Urgency) =>
  urgency === "URGENT"
    ? { name: "TUNE" as const, position: bar % 8, part: form.length }
    : findChasePlace(bar);

/** And everybody plays it higher, and nobody asks why. */
const shiftOf = (urgency: Urgency) => (urgency === "URGENT" ? 2 : 0);

function findHarmony(bar: number, urgency: Urgency = "PLAYING"): Harmony {
  if (urgency === "WAITING") return findChord(parts.RIFF.chords, bar);
  const { name, position } = findPart(bar, urgency);
  return transpose(findChord(parts[name].chords, position), shiftOf(urgency));
}

function tempoAt(_: number, urgency: Urgency = "PLAYING"): number {
  if (urgency === "WAITING") return 116;
  return urgency === "URGENT" ? 188 : 174;
}

/** Everybody only shuffles their feet, and somebody tunes the guitar. */
function composeWaiting(number: number): readonly Note[] {
  const bar = new Bar(number, { tempo: tempoAt(number, "WAITING") });
  const harmony = findHarmony(number, "WAITING");
  const next = findHarmony(number + 1, "WAITING");
  const position = number % 4;
  bar.bass(position % 2 ? "R..R5.L." : "R..R..5.", harmony, next, 0.62);
  bar.beat(claps, "..x...x.", 0.5);
  bar.beat(knuckles, "o.xo..x.", 0.8);
  bar.beat(lids, "x.o.x.o.x.o.x.oo", 0.8);
  if (number % 8 >= 4) bar.beat(barrel, "X..x..x.", 0.6);
  if (position === 3) bar.toms(toms, "......34", 0.4);
  const phrase = parts.RIFF.lead[position] ?? [];
  if (number % 8 >= 4) bar.melody(guitar, phrase, { volume: 0.42 });
  else if (position === 0) {
    bar.melody(guitar, phrase.slice(0, 5), { volume: 0.36 });
  }
  return bar.notes;
}

function composeBar(
  number: number,
  urgency: Urgency = "PLAYING",
): readonly Note[] {
  if (urgency === "WAITING") return composeWaiting(number);
  const { name, position, part } = findPart(number, urgency);
  const { chords, lead, shout } = parts[name];
  const isUrgent = urgency === "URGENT";
  const bar = new Bar(number, { tempo: tempoAt(number, urgency) });
  const harmony = findHarmony(number, urgency);
  const next = findHarmony(number + 1, urgency);
  const shift = shiftOf(urgency);
  const isFirst = position === 0;
  const isLast = position === chords.length - 1;
  const phrase = lead[position] ?? [];
  const answer = shout[position] ?? [];

  if (isFirst && (number > 0 || isUrgent)) bar.beat(crash, "X.......");
  // The kitchen sink: straight on, with a snare that never quite stops.
  if (name !== "STUMBLE") {
    bar.beat(barrel, isUrgent ? "X.x.X.x." : "X...X..o", 1);
    bar.beat(crate, position % 2 ? "...gX..g.g.gX.og" : "...gX..g.gg.X..g");
    bar.beat(lids, "oXoXoXoX", isUrgent ? 1.25 : 1);
    if (isUrgent) bar.beat(chain, "xoxoxoxoxoxoxoxo", 1.2);
    bar.chords(guitar, ".x.x.x.x", harmony, {
      volume: 0.2,
      around: 60,
      length: 0.16,
      strum: 0.004,
    });
  }

  switch (name) {
    case "RIFF":
      bar.bass("RR8R5R3R", harmony, next, 0.66);
      bar.melody(guitar, phrase, { volume: 0.82, shift, length: 0.8 });
      bar.melody(horn, phrase, { volume: 0.34, shift, length: 0.6 });
      bar.melody(trumpet, answer, { volume: 0.7, shift, length: 0.5 });
      if (position % 2) bar.beat(openLids, ".......x", 0.9);
      break;
    case "TUNE": {
      bar.bass(position % 2 ? "R.5.3.L." : "R.5.R.5.", harmony, next, 0.7);
      const isSecond = part > 1;
      bar.melody(guitar, phrase, { volume: 0.8, shift, length: 0.86 });
      // The second time, the trumpets want it as well.
      if (isSecond) bar.melody(trumpet, phrase, { volume: 0.6, shift });
      else bar.melody(accordion, phrase, { volume: 0.3, shift });
      bar.melody(horn, answer, { volume: 0.72, shift, length: 0.55 });
      bar.pad(horn, harmony, { volume: 0.13, around: 55 });
      break;
    }
    case "SHOUT":
      bar.bass("R.3.5.L.", harmony, next, 0.7);
      bar.melody(trumpet, phrase, { volume: 0.8, shift });
      bar.melody(horn, phrase, { volume: 0.55, shift: shift - 12 });
      bar.melody(guitar, answer, { volume: 0.75, shift });
      bar.pad(accordion, harmony, { volume: 0.18, around: 64 });
      break;
    case "STUMBLE":
      bar.bass(isLast ? "R.R.R.RR" : "R...R...", harmony, next, 0.75);
      bar.beat(barrel, "X...X...", 1);
      bar.beat(claps, "..X...X.", 0.9);
      bar.toms(toms, isLast ? "4.4.3.22" : "4..32..2", 0.6);
      bar.melody(guitar, phrase, { volume: 0.85, shift });
      bar.melody(trumpet, answer, { volume: 0.62, shift, length: 0.5 });
      break;
  }
  if (isLast) {
    // Something falls over, and the next part begins.
    bar.beat(crate, "........o.oxxxXX", 0.8);
    bar.toms(toms, "........1.2.3344", 0.5);
  }
  return bar.notes;
}

export const chase: Piece = {
  name: "chase",
  level: 0.61,
  instruments: [
    bass,
    guitar,
    trumpet,
    horn,
    accordion,
    toms,
    barrel,
    crate,
    lids,
    openLids,
    crash,
    chain,
    claps,
    knuckles,
  ],
  beatsPerBar: 4,
  tempoAt,
  harmonyAt: findHarmony,
  compose: composeBar,
};
