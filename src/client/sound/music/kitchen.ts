import { Bar } from "./arrangement.ts";
import {
  accordion,
  barrel,
  bass,
  bottles,
  broom,
  clarinet,
  crash,
  crate,
  knuckles,
  lids,
  mutedTrumpet,
  piano,
} from "./instruments.ts";
import { findChord, readChords, readMelody, transpose } from "./notation.ts";
import { deal } from "./themes.ts";
import type { Harmony, Note, Piece, Urgency } from "./piece.ts";

// Five orders at once and only two hands: an upright piano that never sits down,
// and a clarinet that carries plates past it.

const parts = {
  /** Business is good: the friendly tune of the market, in a hurry. */
  ORDERS: deal,
  /** Where is the salt? */
  RUSH: {
    chords: readChords("F Fo Gm C9 F Dm Gm C9"),
    melody: readMelody(
      `F5 E5 F5 A5 C6 . A5 . | B4 D5 F5 D5 B4 . - - |
       Bb4 A4 Bb4 D5 G5 . D5 . | E5 G5 E5 C5 Bb4 . - - |
       F5 E5 F5 A5 C6 . A5 . | A5 . F5 . D5 . - - |
       D5 G5 D5 Bb4 G4 Bb4 D5 G5 | E5 . C5 . Bb4 . G4 .`,
    ),
    answers: readMelody(
      `- - - - - - - - | - - - - - D5 F5 D5 |
       - - - - - - - - | - - - - - C5 E5 C5 |
       - - - - - - - - | - - - - - - F4 A4 |
       - - - - - - - - | - - - - C5 C5 - -`,
    ),
  },
} as const;
type PartName = keyof typeof parts;

const form: readonly PartName[] = ["ORDERS", "RUSH", "ORDERS"];
const barsPerPart = 8;

function findPlace(bar: number): { name: PartName; position: number } {
  const part = Math.floor(bar / barsPerPart) % form.length;
  return { name: form[part] ?? "ORDERS", position: bar % barsPerPart };
}

const shiftOf = (urgency: Urgency) => (urgency === "URGENT" ? 2 : 0);

function findHarmony(bar: number, urgency: Urgency = "PLAYING"): Harmony {
  if (urgency === "WAITING") return findChord(parts.ORDERS.chords, bar);
  const { name, position } = findPlace(
    // In the last seconds, there is only the tune, with everybody.
    bar + (urgency === "URGENT" ? 2 * barsPerPart : 0),
  );
  return transpose(findChord(parts[name].chords, position), shiftOf(urgency));
}

function tempoAt(_: number, urgency: Urgency = "PLAYING"): number {
  if (urgency === "WAITING") return 120;
  return urgency === "URGENT" ? 176 : 156;
}

function composeBar(
  number: number,
  urgency: Urgency = "PLAYING",
): readonly Note[] {
  const isWaiting = urgency === "WAITING";
  const isUrgent = urgency === "URGENT";
  const tempo = tempoAt(number, urgency);
  const bar = new Bar(number, { tempo, swing: 0.58 });
  const harmony = findHarmony(number, urgency);
  const next = findHarmony(number + 1, urgency);

  // Left hand, right hand, as on every piano that has lost a wheel.
  bar.bass(number % 4 === 3 ? "R.5.3.L." : "R...5...", harmony, next, 0.68);
  bar.chords(piano, "..x...x.", harmony, {
    volume: isWaiting ? 0.3 : 0.44,
    around: 63,
    length: 0.3,
  });
  bar.beat(broom, isWaiting ? "..o...o." : "o.X.o.Xo", 1);
  bar.beat(knuckles, number % 2 ? "x..x..x." : "..x..x..", 0.9);
  if (isWaiting) {
    if (number % 4 === 1) bar.beat(knuckles, ".....xx.", 0.8);
    return bar.notes;
  }

  const { name, position } = findPlace(
    number + (isUrgent ? 2 * barsPerPart : 0),
  );
  const { melody, answers } = parts[name];
  const shift = shiftOf(urgency);
  const part = isUrgent ? 2 : Math.floor(number / barsPerPart) % form.length;
  if (position === 0 && (number > 0 || isUrgent)) {
    bar.beat(crash, "X.......", 0.7);
  }
  bar.beat(barrel, isUrgent ? "X.x.X.x." : "X...x...", 0.8);
  bar.beat(lids, isUrgent ? "xoxoxoxo" : "x.xox.xo", 1);
  if (isUrgent) bar.beat(crate, "..X...X.", 0.8);
  bar.pad(accordion, harmony, { volume: 0.13, around: 60 });

  const phrase = melody[position] ?? [];
  const lead = part === 1 ? piano : clarinet;
  bar.melody(lead, phrase, { volume: part === 1 ? 0.84 : 0.76, shift });
  if (part === 2) bar.melody(piano, phrase, { volume: 0.5, shift: shift + 12 });
  bar.melody(mutedTrumpet, answers[position] ?? [], {
    volume: 0.62,
    shift,
    length: 0.6,
  });
  // The bell on the counter: one more is ready.
  if (position % 4 === 3) {
    bar.melody(bottles, readMelody("- - - - - - C6 -")[0] ?? [], {
      volume: 0.32,
      shift,
    });
  }
  return bar.notes;
}

export const kitchen: Piece = {
  name: "kitchen",
  level: 0.64,
  instruments: [
    bass,
    piano,
    clarinet,
    mutedTrumpet,
    accordion,
    bottles,
    broom,
    knuckles,
    lids,
    barrel,
    crate,
    crash,
  ],
  beatsPerBar: 4,
  tempoAt,
  harmonyAt: findHarmony,
  compose: composeBar,
};
