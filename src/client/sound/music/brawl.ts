import { Bar } from "./arrangement.ts";
import {
  anvil,
  barrel,
  bass,
  claps,
  crash,
  crate,
  guitar,
  horn,
  lid,
  lids,
  piano,
  toms,
  trumpet,
} from "./instruments.ts";
import { findChord, readChords, readMelody, transpose } from "./notation.ts";
import type { Harmony, Note, Piece, Urgency } from "./piece.ts";

// Chairs fly, and the piano goes on: everybody stamps on the first and the third
// beat, the trombones are drunk, and nobody will remember who has started it.

const swingShare = 0.6;

const parts = {
  /** Stamp, stamp, clap. Everybody gets it at once. */
  STAMP: {
    chords: readChords("Dm Dm Gm A7"),
    riff: readMelody(
      `D3 . D3 F3 - D3 G3 F3 | D3 . D3 F3 - A3 G#3 G3 |
       G3 . G3 Bb3 - G3 D3 F3 | A3 . A3 C#4 - A3 G3 E3`,
    ),
    lead: readMelody(
      `- - - - - - - - | - - - - A4 A4 D5 - |
       - - - - - - - - | - - - - C#5 C#5 E5 -`,
    ),
  },
  /** The main tune, shouted. */
  ROAR: {
    chords: readChords("Dm A7 Dm A7 Dm Gm A7 Dm"),
    riff: readMelody(
      `D3 . - - - - D3 E3 | C#3 . - - - - E3 G3 |
       D3 . - - - - D3 E3 | C#3 . - - G3 E3 C#3 A2 |
       D3 . F3 . A3 . F3 . | G3 . Bb3 . D4 . Bb3 . |
       A3 . G3 . E3 . C#3 . | D3 . - - D3 D3 - -`,
    ),
    lead: readMelody(
      `D5 . A4 D5 - F5 . - | E5 . C#5 . A4 . - - |
       D5 . A4 D5 - F5 . - | G5 . E5 . C#5 . - - |
       A5 . . F5 D5 . A4 . | Bb4 . D5 . G5 . F5 E5 |
       E5 . C#5 E5 A4 . Bb4 C#5 | D5 . - - - - - -`,
    ),
  },
  /** Somebody has found the piano. */
  TUMBLE: {
    chords: readChords("Bb6 F Gm A7"),
    riff: readMelody(
      `Bb2 . . . F3 . . . | F3 . . . C3 . . . |
       G3 . . . D3 . . . | A2 - A2 - C#3 - E3 -`,
    ),
    lead: readMelody(
      `D5 F5 D5 Bb4 G4 Bb4 D5 F5 | C5 F5 C5 A4 F4 A4 C5 A4 |
       Bb4 D5 Bb4 G4 D4 G4 Bb4 D5 | C#5 E5 G5 E5 C#5 A4 G4 E4`,
    ),
  },
} as const;
type PartName = keyof typeof parts;

const form: readonly PartName[] = [
  "STAMP",
  "ROAR",
  "TUMBLE",
  "STAMP",
  "ROAR",
  "TUMBLE",
];
const barsPerRound = form.reduce(
  (sum, name) => sum + parts[name].chords.length,
  0,
);

function findPlace(
  bar: number,
  urgency: Urgency = "PLAYING",
): { name: PartName; position: number } {
  // In the last seconds, there is only the tune.
  if (urgency === "URGENT") return { name: "ROAR", position: bar % 8 };
  let position = bar % barsPerRound;
  for (const name of form) {
    const { length } = parts[name].chords;
    if (position < length) return { name, position };
    position -= length;
  }
  throw new RangeError(`There is no bar ${bar}`);
}

const shiftOf = (urgency: Urgency) => (urgency === "URGENT" ? 2 : 0);

function findHarmony(bar: number, urgency: Urgency = "PLAYING"): Harmony {
  if (urgency === "WAITING") return findChord(parts.STAMP.chords, bar);
  const { name, position } = findPlace(bar, urgency);
  return transpose(findChord(parts[name].chords, position), shiftOf(urgency));
}

function tempoAt(_: number, urgency: Urgency = "PLAYING"): number {
  if (urgency === "WAITING") return 112;
  return urgency === "URGENT" ? 152 : 138;
}

function composeBar(
  number: number,
  urgency: Urgency = "PLAYING",
): readonly Note[] {
  const isWaiting = urgency === "WAITING";
  const isUrgent = urgency === "URGENT";
  const tempo = tempoAt(number, urgency);
  const bar = new Bar(number, { tempo, swing: swingShare });
  const harmony = findHarmony(number, urgency);
  const next = findHarmony(number + 1, urgency);

  if (isWaiting) {
    // Somebody rolls up their sleeves.
    const position = number % 4;
    bar.bass(position % 2 ? "R...R.5." : "R...R...", harmony, next, 0.7);
    bar.beat(barrel, "X...X...", 0.7);
    bar.beat(claps, "..x...x.", 0.6);
    bar.chords(piano, "..x...x.", harmony, { volume: 0.3, around: 62 });
    if (number % 8 >= 4) {
      const { riff } = parts.STAMP;
      bar.melody(horn, riff[position] ?? [], { volume: 0.36, length: 0.7 });
    }
    return bar.notes;
  }

  const { name, position } = findPlace(number, urgency);
  const { chords, riff, lead } = parts[name];
  const shift = shiftOf(urgency);
  const isLast = position === chords.length - 1;
  const phrase = lead[position] ?? [];
  if (position === 0 && (number > 0 || isUrgent)) {
    bar.beat(crash, "X.......");
  }

  bar.beat(barrel, isUrgent ? "X.X.X.X." : "X..xX...", 1);
  bar.beat(crate, position % 2 ? "g.X.ggXo" : "g.X..gX.", 1);
  bar.beat(claps, "..X...X.", 0.8);
  bar.beat(lids, isUrgent ? "xoxoxoxo" : "x.xox.xo", 1.1);
  // Oompah: the bass on the beat, the piano in between.
  bar.chords(piano, "..x...x.", harmony, { volume: 0.34, around: 64 });

  switch (name) {
    case "STAMP":
      bar.bass("R...R.5.", harmony, next, 0.72);
      bar.melody(horn, riff[position] ?? [], {
        volume: 0.95,
        shift,
        length: 0.72,
      });
      bar.melody(guitar, riff[position] ?? [], { volume: 0.5, shift });
      bar.melody(trumpet, phrase, { volume: 0.72, shift, length: 0.6 });
      bar.beat(anvil, position % 2 ? "....XX.." : "........", 0.9);
      break;
    case "ROAR":
      bar.bass("R.5.R.L.", harmony, next, 0.72);
      bar.melody(trumpet, phrase, { volume: 0.78, shift });
      bar.melody(horn, phrase, { volume: 0.6, shift: shift - 12 });
      bar.melody(piano, phrase, { volume: 0.4, shift: shift + 12 });
      break;
    case "TUMBLE":
      bar.bass("R.3.5.L.", harmony, next, 0.72);
      bar.melody(piano, phrase, { volume: 0.86, shift });
      bar.melody(horn, riff[position] ?? [], { volume: 0.55, shift });
      bar.beat(lid, "...x...x", 0.8);
      break;
  }
  if (isLast) bar.toms(toms, "........1.223344", 0.62);
  return bar.notes;
}

export const brawl: Piece = {
  name: "brawl",
  level: 0.6,
  instruments: [
    bass,
    horn,
    trumpet,
    piano,
    guitar,
    toms,
    barrel,
    crate,
    claps,
    lids,
    lid,
    anvil,
    crash,
  ],
  beatsPerBar: 4,
  tempoAt,
  harmonyAt: findHarmony,
  compose: composeBar,
};
