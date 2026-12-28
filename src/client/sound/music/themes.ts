import { type PhraseNote, readChords, readMelody } from "./notation.ts";
import type { Harmony } from "./piece.ts";

// The tunes of the whole game. Every mood plays them in its own way, so that
// somebody who has been here for an evening can whistle them on the way home.

export interface Tune {
  readonly chords: readonly Harmony[];
  readonly melody: readonly (readonly PhraseNote[])[];
  /** What somebody else throws in while the melody breathes. */
  readonly answers: readonly (readonly PhraseNote[])[];
}

const createTune = (chords: string, melody: string, answers: string): Tune => ({
  chords: readChords(chords),
  melody: readMelody(melody),
  answers: readMelody(answers),
});

/**
 * The main one: somebody comes down the street as if nothing had happened, and
 * then there are two knocks at the back door.
 */
export const knock = createTune(
  "Dm A7 Dm A7 Dm Gm A7 Dm",
  `D5 . A4 D5 - F5 . - | E5 . C#5 . A4 . - - |
   D5 . A4 D5 - F5 . - | G5 . E5 . C#5 . - - |
   A5 . . F5 D5 . A4 . | Bb4 . D5 . G5 . F5 E5 |
   E5 . C#5 E5 A4 . Bb4 C#5 | D5 . . - - - - -`,
  `- - - - - - - - | - - - - - - E4 G4 |
   - - - - - - - - | - - - - - - G4 E4 |
   - - - - - - - - | - - - - - - - - |
   - - - - - - - - | - - - - D4 D4 - -`,
);

/** The other side of the street: a long story, and none of it is true. */
export const story = createTune(
  "Gm C9 F Bb Gm Dm E7 A7",
  `Bb4 . . D5 G5 . F5 . | E5 . . C5 G4 . . - |
   A4 . . C5 F5 . E5 . | D5 . . Bb4 F4 . . - |
   G4 . Bb4 . D5 . G5 . | F5 . . D5 A4 . . - |
   G#4 . B4 . D5 . E5 . | C#5 . . . E5 . - -`,
  `- - - - - - - - | - - - - - - C4 E4 |
   - - - - - - - - | - - - - - - D4 F4 |
   - - - - - - - - | - - - - - - F4 E4 |
   - - - - - - - - | - - - - - A4 G4 E4`,
);

/** For a moment, business is good. */
export const deal = createTune(
  "F F C9 C9 Gm C9 F A7",
  `C5 C5 - A4 C5 . F5 . | F5 . D5 . C5 . - - |
   Bb4 Bb4 - G4 Bb4 . E5 . | E5 . C5 . G4 . - - |
   D5 D5 - Bb4 D5 . G5 . | G5 . E5 . C5 . Bb4 . |
   A4 . C5 . F5 . . . | E5 . . - - - - -`,
  `- - - - - - - - | - - - - - - A4 C5 |
   - - - - - - - - | - - - - - - Bb4 G4 |
   - - - - - - - - | - - - - - - - - |
   - - - - - - - - | - - - - C#4 C#4 - -`,
);

/** Nothing happens, and somebody hums while it does. */
export const idle = createTune(
  "Dm Dm Gm Dm Bb6 Bb6 A7 A7",
  `- - - - D5 . F5 . | A4 . . . . . - - |
   - - - - G4 . Bb4 . | A4 . . . - - - - |
   - - - - D5 . F5 . | G5 . . . . . - - |
   - - - - E5 . C#5 . | A4 . . . - - - -`,
  `- - - - - - - - | - - - - - - D4 F4 |
   - - - - - - - - | - - - - - F4 D4 - |
   - - - - - - - - | - - - - - - F4 D4 |
   - - - - - - - - | - - - - A3 A3 - -`,
);
