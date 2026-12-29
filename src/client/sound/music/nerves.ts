import { Bar } from "./arrangement.ts";
import { accordion, bass, bottles, clarinet } from "./instruments.ts";
import { findChord, readChords, readMelody } from "./notation.ts";
import type { Harmony, Note, Piece } from "./piece.ts";

// Hardly any music at all. In these games, everybody waits for a sound or for a
// moment, so nothing in here has a beat, nothing begins suddenly, and nobody could
// mistake it for a hint. It only says that something is about to happen.

const chords = readChords("Dm Dm Bb Do Dm Gm Do A7");
/** Single notes, far apart, and never where anybody would expect them. */
const drops = readMelody(
  `- - - A5 - - - - | - - - - - - - - | - - - - - F5 - - |
   - - G#5 - - - - - | - - - - - - D5 - | - - - - - - - - |
   - - - B5 - - - - | - - - - C#5 - - -`,
);
const sighs = readMelody(
  `- - - - - - - - | D4 . . . F4 . . . | - - - - - - - - |
   - - - - - - - - | - - - - - - - - | D4 . . . Bb3 . . . |
   - - - - - - - - | C#4 . . . . . . -`,
);

const findHarmony = (bar: number): Harmony => findChord(chords, bar);

function composeBar(number: number): readonly Note[] {
  const bar = new Bar(number, { tempo: 66 });
  const harmony = findHarmony(number);
  const position = number % chords.length;
  // Somebody breathes, very slowly.
  bar.pad(accordion, harmony, { volume: 0.2, around: 53 });
  if (position % 2 === 0) bar.bass("R.......", harmony, harmony, 0.42);
  bar.melody(bottles, drops[position] ?? [], { volume: 0.26 });
  bar.melody(clarinet, sighs[position] ?? [], { volume: 0.3 });
  return bar.notes;
}

export const nerves: Piece = {
  name: "nerves",
  level: 0.67,
  tapeLevel: 0.45,
  instruments: [accordion, bass, bottles, clarinet],
  beatsPerBar: 4,
  tempoAt: () => 66,
  harmonyAt: findHarmony,
  compose: composeBar,
};
