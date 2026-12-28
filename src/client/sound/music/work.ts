import { Bar } from "./arrangement.ts";
import {
  accordion,
  anvil,
  banjo,
  barrel,
  bass,
  chain,
  claps,
  clarinet,
  crash,
  crate,
  horn,
  lid,
  lids,
  whistle,
} from "./instruments.ts";
import { findChord, readChords, readMelody, transpose } from "./notation.ts";
import type { Harmony, Note, Piece, Urgency } from "./piece.ts";

// Many hands and one beat: somebody calls, all others answer, and on every first
// beat something heavy moves. Whoever works to it is never late.

const parts = {
  /** Heave! And everybody answers. */
  CALL: {
    chords: readChords("Dm Dm C C Dm Dm A7 Dm"),
    call: readMelody(
      `A4 . D5 . . - A4 D5 | F5 . D5 . - - - - |
       G4 . C5 . . - G4 C5 | E5 . C5 . - - - - |
       A4 . D5 . . - A4 D5 | F5 . A5 . F5 . D5 . |
       E5 . E5 . C#5 . A4 . | D5 . - - - - - -`,
    ),
    answer: readMelody(
      `- - - - - - - - | - - - - D4 . A3 . |
       - - - - - - - - | - - - - C4 . G3 . |
       - - - - - - - - | - - - - - - - - |
       - - - - - - - - | - - - - D4 D4 - -`,
    ),
  },
  /** The other half of the shift, a bit friendlier. */
  HAUL: {
    chords: readChords("F C Dm Dm Bb F A7 A7"),
    call: readMelody(
      `C5 . A4 C5 F5 . C5 . | E5 . C5 . G4 . - - |
       D5 . A4 D5 F5 . D5 . | A5 . F5 . D5 . - - |
       D5 . Bb4 D5 F5 . D5 . | C5 . A4 . F4 . - - |
       E5 . C#5 . A4 . C#5 . | E5 . . . - - - -`,
    ),
    answer: readMelody(
      `- - - - - - - - | - - - - - - G3 C4 |
       - - - - - - - - | - - - - - - A3 D4 |
       - - - - - - - - | - - - - - - A3 C4 |
       - - - - - - - - | - - - - A3 A3 C#4 E4`,
    ),
  },
} as const;
type PartName = keyof typeof parts;

const form: readonly PartName[] = ["CALL", "HAUL", "CALL"];
const barsPerPart = 8;

function findPlace(bar: number): { name: PartName; position: number } {
  const part = Math.floor(bar / barsPerPart) % form.length;
  return { name: form[part] ?? "CALL", position: bar % barsPerPart };
}

const shiftOf = (urgency: Urgency) => (urgency === "URGENT" ? 2 : 0);

function findHarmony(bar: number, urgency: Urgency = "PLAYING"): Harmony {
  if (urgency === "WAITING") return findChord(parts.CALL.chords, bar);
  const { name, position } = findPlace(
    // In the last seconds, there is only the tune, with everybody.
    bar + (urgency === "URGENT" ? 2 * barsPerPart : 0),
  );
  return transpose(findChord(parts[name].chords, position), shiftOf(urgency));
}

function tempoAt(_: number, urgency: Urgency = "PLAYING"): number {
  return urgency === "URGENT" ? 134 : 120;
}

function composeBar(
  number: number,
  urgency: Urgency = "PLAYING",
): readonly Note[] {
  const isWaiting = urgency === "WAITING";
  const isUrgent = urgency === "URGENT";
  const tempo = tempoAt(number, urgency);
  const bar = new Bar(number, { tempo, swing: 0.56, swingLength: 0.5 });
  const harmony = findHarmony(number, urgency);
  const next = findHarmony(number + 1, urgency);
  // The beat comes first here, everything else hangs on it.
  bar.beat(barrel, "X.X.X.X.", isWaiting ? 0.7 : 1);
  bar.beat(anvil, "..X...X.", isWaiting ? 0.6 : 1);
  if (isWaiting) {
    bar.bass("R...5...", harmony, next, 0.66);
    bar.beat(chain, "x.oxx.oxx.oxx.ox", 0.8);
    bar.chords(banjo, "..x...x.", harmony, { volume: 0.3, strum: 0.01 });
    return bar.notes;
  }

  const { name, position } = findPlace(
    number + (isUrgent ? 2 * barsPerPart : 0),
  );
  const { call, answer } = parts[name];
  const shift = shiftOf(urgency);
  const isSecond =
    isUrgent || number % (barsPerPart * form.length) >= 2 * barsPerPart;
  if (position === 0 && (number > 0 || isUrgent)) {
    bar.beat(crash, "X.......", 0.8);
  }
  bar.beat(crate, "...g..g.g.g..g.g", 1);
  bar.beat(claps, "....X.......X...", 0.75);
  bar.beat(chain, isUrgent ? "xoxoxoxoxoxoxoxo" : "x.oxx.oxx.oxx.ox", 1);
  if (isUrgent) bar.beat(lids, ".x.x.x.x", 1.2);
  bar.bass(position % 4 === 3 ? "R.5.3.L." : "R.5.R.5.", harmony, next, 0.72);
  // Rolls through the chord, so there is always something in motion.
  bar.chords(banjo, "x..x..x.x..x..x.", harmony, {
    volume: 0.26,
    around: 67,
    strum: 0.028,
    length: 0.4,
  });
  bar.pad(accordion, harmony, { volume: 0.15, around: 60 });

  const lead = name === "CALL" ? whistle : clarinet;
  bar.melody(lead, call[position] ?? [], { volume: 0.74, shift });
  if (isSecond) {
    bar.melody(horn, call[position] ?? [], { volume: 0.5, shift: shift - 12 });
  }
  bar.melody(horn, answer[position] ?? [], {
    volume: 0.95,
    shift,
    length: 0.8,
  });
  if (position === barsPerPart - 1) bar.beat(lid, "............x.xX", 0.8);
  return bar.notes;
}

export const work: Piece = {
  name: "work",
  level: 0.6,
  instruments: [
    bass,
    whistle,
    clarinet,
    horn,
    banjo,
    accordion,
    barrel,
    anvil,
    crate,
    claps,
    chain,
    lids,
    lid,
    crash,
  ],
  beatsPerBar: 4,
  tempoAt,
  harmonyAt: findHarmony,
  compose: composeBar,
};
