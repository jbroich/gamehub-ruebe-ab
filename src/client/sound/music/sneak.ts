import { Bar } from "./arrangement.ts";
import {
  accordion,
  barrel,
  bass,
  bottles,
  broom,
  clarinet,
  crate,
  guitar,
  knuckles,
  lids,
  mutedTrumpet,
  pizzicato,
} from "./instruments.ts";
import { findChord, readChords, readMelody, transpose } from "./notation.ts";
import type { Harmony, Note, Piece, Urgency } from "./piece.ts";

// On tiptoe: a bass, some violins that hold their breath, and a trumpet behind a
// sink plunger. There is more silence in it than anything else, because whoever
// sneaks listens. The tune is the main one, in pieces.

const swingShare = 0.65;

const parts = {
  /** Down the stairs, one after the other. */
  TIPTOE: {
    chords: readChords("Dm Dm Bb A7"),
    steps: readMelody(
      `D4 - F4 - A4 - F4 - | D4 - F4 - G#4 A4 - - |
       D4 - F4 - Bb4 - F4 - | C#4 - E4 - A4 - G4 -`,
    ),
    lead: readMelody(
      `- - - - - - - - | - - - - - - A4 D5 |
       F5 . - - - - - - | - - - - E5 C#5 - -`,
    ),
  },
  /** Somebody hums it, just loud enough. */
  HUM: {
    chords: readChords("Dm A7 Dm A7 Dm Gm A7 Dm"),
    steps: readMelody(
      `D4 - - - F4 - A4 - | C#4 - - - E4 - G4 - |
       D4 - - - F4 - A4 - | C#4 - - - E4 - G4 - |
       D4 - - - F4 - A4 - | D4 - - - G4 - Bb4 - |
       C#4 - - - E4 - G4 - | D4 - - - - - - -`,
    ),
    lead: readMelody(
      `D5 . A4 D5 - F5 . - | - - - - - - - - |
       D5 . A4 D5 - F5 . - | G5 . E5 . C#5 - - - |
       A5 . . F5 D5 . - - | Bb4 . D5 . G5 . - - |
       E5 - C#5 - A4 - - - | - - - - - - - -`,
    ),
  },
  /** Was there somebody? */
  FREEZE: {
    chords: readChords("Do Do A7 A7"),
    steps: readMelody(
      `- - - - - - - - | G#4 - - F4 - - D4 - |
       - - - - - - - - | G4 - - E4 - - C#4 -`,
    ),
    lead: readMelody(
      `B4 . . . G#4 . . - | - - - - - - - - |
       A4 . . . C#5 . . - | - - - - - - - -`,
    ),
  },
} as const;
type PartName = keyof typeof parts;

const form: readonly PartName[] = ["TIPTOE", "HUM", "FREEZE", "TIPTOE", "HUM"];
const barsPerRound = form.reduce(
  (sum, name) => sum + parts[name].chords.length,
  0,
);

function findPlace(
  bar: number,
  urgency: Urgency = "PLAYING",
): { name: PartName; position: number } {
  // In the last seconds, there is only the tune.
  if (urgency === "URGENT") return { name: "HUM", position: bar % 8 };
  let position = bar % barsPerRound;
  for (const name of form) {
    const { length } = parts[name].chords;
    if (position < length) return { name, position };
    position -= length;
  }
  throw new RangeError(`There is no bar ${bar}`);
}

const shiftOf = (urgency: Urgency) => (urgency === "URGENT" ? 1 : 0);

function findHarmony(bar: number, urgency: Urgency = "PLAYING"): Harmony {
  if (urgency === "WAITING") return findChord(parts.TIPTOE.chords, bar);
  const { name, position } = findPlace(bar, urgency);
  return transpose(findChord(parts[name].chords, position), shiftOf(urgency));
}

function tempoAt(_: number, urgency: Urgency = "PLAYING"): number {
  return urgency === "URGENT" ? 138 : 116;
}

function composeBar(
  number: number,
  urgency: Urgency = "PLAYING",
): readonly Note[] {
  const isWaiting = urgency === "WAITING";
  const isUrgent = urgency === "URGENT";
  const place = isWaiting
    ? { name: "TIPTOE" as const, position: number % 4 }
    : findPlace(number, urgency);
  const { name, position } = place;
  const { steps, lead } = parts[name];
  const tempo = tempoAt(number, urgency);
  const bar = new Bar(number, { tempo, swing: swingShare });
  const harmony = findHarmony(number, urgency);
  const next = findHarmony(number + 1, urgency);
  const shift = shiftOf(urgency);
  const round = Math.floor(number / barsPerRound);

  const foot = steps[position] ?? [];
  bar.melody(pizzicato, foot, { volume: 0.62, shift, length: 0.5 });
  if (name === "FREEZE") {
    if (position % 2 === 0) bar.bass("R.......", harmony, next, 0.7);
    bar.pad(accordion, harmony, { volume: 0.13, around: 58 });
    bar.beat(knuckles, position % 2 ? "......oo" : "...o....", 0.8);
    bar.beat(lids, isUrgent ? "xoxoxoxoxoxoxoxo" : "x.x.x.x.", 0.8);
  } else {
    bar.bass(position % 2 ? "R.5.3.L." : "R...5...", harmony, next, 0.74);
    // Two fingers, on every second beat.
    bar.beat(knuckles, "..x...x.", 0.9);
    bar.beat(lids, isUrgent ? "x.xox.xo" : "..xo..xo", 0.8);
    if (!isWaiting) bar.beat(broom, "..o...o.", 0.8);
    bar.chords(guitar, position % 2 ? "...o...." : ".......o", harmony, {
      volume: 0.26,
      around: 58,
      length: 0.3,
      strum: 0.012,
    });
  }
  if (isUrgent) {
    bar.beat(barrel, "X...X...", 0.8);
    bar.beat(crate, "g.og.gog", 0.8);
  } else if (name === "HUM") bar.beat(barrel, "x.......", 0.6);
  if (isWaiting) return bar.notes;

  const player = name === "HUM" && round % 2 ? clarinet : mutedTrumpet;
  bar.melody(player, lead[position] ?? [], { volume: 0.72, shift });
  if (name === "HUM" && position === 7) {
    // The two knocks, but nobody is supposed to hear them.
    bar.beat(knuckles, "....xx..", 1.3);
  }
  if (name === "TIPTOE" && position === 1) {
    bar.melody(bottles, lead[position] ?? [], { volume: 0.3, shift });
  }
  return bar.notes;
}

export const sneak: Piece = {
  name: "sneak",
  level: 0.61,
  tapeLevel: 0.8,
  instruments: [
    bass,
    pizzicato,
    mutedTrumpet,
    clarinet,
    guitar,
    accordion,
    bottles,
    knuckles,
    lids,
    broom,
    barrel,
    crate,
  ],
  beatsPerBar: 4,
  tempoAt,
  harmonyAt: findHarmony,
  compose: composeBar,
};
