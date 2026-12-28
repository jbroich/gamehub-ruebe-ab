import { Bar } from "./arrangement.ts";
import {
  accordion,
  barrel,
  bass,
  chain,
  crate,
  horn,
  lid,
  percussion,
} from "./instruments.ts";
import { readChords, readMelody } from "./notation.ts";
import type { Harmony, Piece } from "./piece.ts";

// The final ranking: a waltz for people who can hardly stand any longer. It is
// the only piece that ends, because the evening does so, too.

const chords = readChords("D D G D Bm E9 A9 A9 D D9 G Gm D A9 D A9 D D");
const melody = readMelody(
  `F#4 . . . A4 . | D5 . . . . - | B4 . . . A4 . | F#4 . . . . - |
   D4 . F#4 . B4 . | G#4 . . . E4 . | C#5 . . . B4 . | A4 . . . - - |
   F#4 . . . A4 . | C5 . . . . - | B4 . . . D5 . | Bb4 . . . G4 . |
   A4 . F#4 . D4 . | E4 . G4 . C#4 . | D4 . . . - - | - - A4 - A4 - |
   D5 - - - - - | - - - - - -`,
);
/** The accordion agrees, a third below. */
const second = readMelody(
  `D4 . . . F#4 . | A4 . . . . - | G4 . . . F#4 . | D4 . . . . - |
   B3 . D4 . F#4 . | E4 . . . D4 . | G4 . . . G4 . | E4 . . . - - |
   D4 . . . F#4 . | F#4 . . . . - | G4 . . . B4 . | G4 . . . D4 . |
   F#4 . D4 . A3 . | C#4 . E4 . A3 . | F#4 . . . - - | - - G4 - G4 - |
   F#4 - - - - - | - - - - - -`,
);

const lastBeat = chords.length - 2;

function findHarmony(bar: number): Harmony {
  const harmony = chords[Math.min(bar, chords.length - 1)];
  if (!harmony) throw new RangeError(`Bar ${bar} has no chord`);
  return harmony;
}

export const closing: Piece = {
  name: "closing time",
  instruments: [bass, horn, accordion, ...percussion],
  beatsPerBar: 3,
  barCount: chords.length,
  // Slows down where everybody has to hold on to somebody.
  tempoAt: (bar) => (bar < 12 ? 144 : bar < 15 ? 132 : 126),
  harmonyAt: findHarmony,
  compose(number) {
    const bar = new Bar(number);
    const harmony = findHarmony(number);
    const phrase = melody[number] ?? [];
    bar.melody(horn, phrase, { volume: 1 });
    bar.melody(accordion, second[number] ?? [], { volume: 0.6 });
    if (number === lastBeat) {
      bar.beat(barrel, "X.....", 1, 3);
      bar.beat(lid, "X.....", 1, 3);
      bar.beat(crate, "X.....", 0.8, 3);
      bar.bass("R.....", harmony, harmony, 0.8);
      return bar.notes;
    }
    if (number > lastBeat) return bar.notes;
    if (number === lastBeat - 1) {
      bar.beat(crate, "..X.X.", 0.9, 3);
      bar.bass("..5.5.", harmony, harmony, 0.7);
      return bar.notes;
    }
    bar.bass(number % 2 ? "5....." : "R.....", harmony, harmony, 0.6);
    bar.chords("..x.x.", harmony, 0.26, 3);
    bar.beat(barrel, "X.....", 0.9, 3);
    bar.beat(chain, "..x.x.", 1, 3);
    if (number >= 8) bar.beat(crate, "..x.o.", 0.7, 3);
    if (number % 4 === 3) bar.beat(lid, "...oxx", 0.7, 3);
    return bar.notes;
  },
};
