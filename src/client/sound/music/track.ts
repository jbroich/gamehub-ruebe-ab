import { Bar } from "./arrangement.ts";
import {
  accordion,
  barrel,
  bass,
  chain,
  crate,
  horn,
  knuckles,
  lid,
  percussion,
  pipe,
} from "./instruments.ts";
import { readChords, readMelody, transpose } from "./notation.ts";
import type { Harmony, Note, Piece } from "./piece.ts";

// For everything that runs towards something and dodges: fast, straight and
// short of breath. Gets faster and, after every round, a bit higher.

const slowest = 138;
const fastest = 172;
const barsUntilFastest = 36;

/** One round lasts about half a minute, most games are over by then. */
const parts = {
  /** Only the bass runs, everybody else looks around. */
  RUN: {
    chords: readChords("Gm Gm Cm Gm"),
    bass: ["RR8R5R3R", "RR8R5.L.", "RR8R5R3R", "RR8R5533"],
    melody: readMelody(
      `- - - - - - G4 Bb4 | - - - - - - - - |
       - - - - - - C5 G4 | - - - - D4 - G4 -`,
    ),
  },
  /** The horn has seen what is coming. */
  CHASE: {
    chords: readChords("Gm Gm Eb D7 Gm Cm D7 Gm"),
    bass: ["RR8R5R3R", "RR8R5.L.", "RR8RRR8R", "RR8R5.L."],
    melody: readMelody(
      `G4 - D5 C#5 D5 - Bb4 G4 | A4 Bb4 - G4 - D4 - - |
       Eb4 - Eb4 G4 - Bb4 - G4 | F#4 . - A4 - D4 - - |
       G4 - D5 C#5 D5 - Bb4 D5 | Eb5 D5 C5 G4 - C5 - - |
       A4 - F#4 D4 - F#4 A4 C5 | Bb4 . G4 - G4 - - -`,
    ),
  },
  /** The accordion gets nervous. */
  PANIC: {
    chords: readChords("Cm Gm Cm Gm Eb Cm D7 D7"),
    bass: ["R.8.R.8.", "R.8.5.L.", "R.8.R.8.", "R.8.5.L."],
    melody: readMelody(
      `C5 Eb5 G5 Eb5 C5 Eb5 D5 C5 | Bb4 D5 G5 D5 Bb4 D5 C5 Bb4 |
       C5 Eb5 G5 Eb5 C5 Eb5 F5 F#5 | G5 . - D5 - Bb4 - - |
       Eb5 G5 Bb5 G5 Eb5 G5 F5 Eb5 | C5 Eb5 G5 Eb5 C5 D5 Eb5 C5 |
       D5 - F#5 - A5 - F#5 - | D5 - - D5 - D5 D5 -`,
    ),
  },
  /** Everybody stumbles over the same barrels. */
  STUMBLE: {
    chords: readChords("Gm Gm Eb D7"),
    bass: ["R...R...", "R...R...", "R...R...", "R.R.R.RR"],
    melody: readMelody(
      `G4 - - - Bb4 - - - | G4 - - - D4 - - - |
       G4 - - - Bb4 - - - | A4 - A4 - F#4 - D4 D4`,
    ),
  },
} as const;
type PartName = keyof typeof parts;

const form: readonly PartName[] = ["RUN", "CHASE", "PANIC", "STUMBLE", "CHASE"];
const barsPerRound = form.reduce(
  (sum, name) => sum + parts[name].chords.length,
  0,
);

export interface TrackPlace {
  readonly name: PartName;
  /** Within the part */
  readonly position: number;
  readonly round: number;
}

export function findPlace(bar: number): TrackPlace {
  let position = bar % barsPerRound;
  const round = Math.floor(bar / barsPerRound);
  for (const name of form) {
    const { length } = parts[name].chords;
    if (position < length) return { name, position, round };
    position -= length;
  }
  throw new RangeError(`There is no bar ${bar}`);
}

function findHarmony(bar: number): Harmony {
  const { name, position, round } = findPlace(bar);
  const harmony = parts[name].chords[position];
  if (!harmony) throw new RangeError(`Bar ${bar} has no chord`);
  return transpose(harmony, round % 4);
}

function composeBar(number: number): readonly Note[] {
  const { name, position, round } = findPlace(number);
  const part = parts[name];
  const harmony = findHarmony(number);
  const bar = new Bar(number);
  const shift = round % 4;
  const isLast = position === part.chords.length - 1;
  const line = part.bass[position % part.bass.length] ?? "R...";
  bar.bass(line, harmony, findHarmony(number + 1), 0.62);

  const phrase = part.melody[position] ?? [];
  switch (name) {
    case "RUN":
      bar.beat(barrel, "X.x.X.x.", 0.9);
      bar.beat(chain, "xoxoxoxoxoxoxoxo", 0.8);
      if (position % 2 === 1) bar.beat(crate, "..X...X.", 0.7);
      bar.melody(horn, phrase, { volume: 0.8, shift });
      break;
    case "CHASE":
      bar.beat(barrel, "X.x.X.xo", 1);
      bar.beat(crate, position % 2 ? "..X...Xo" : "..X..oX.", 0.9);
      bar.beat(chain, "xoxoxoxoxoxoxoxo", 0.9);
      bar.beat(pipe, position % 4 === 3 ? "...x...x" : "........");
      bar.chords("...x..x.", harmony, 0.24);
      bar.melody(horn, phrase, { volume: 1, shift });
      break;
    case "PANIC":
      bar.beat(barrel, "X..xX..x", 0.9);
      bar.beat(crate, "..X...X.", 0.8);
      bar.beat(knuckles, "x.xxx.xxx.xxx.xx", 0.8);
      bar.beat(chain, "o.o.o.o.", 0.9);
      bar.melody(accordion, phrase, { volume: 0.95, shift });
      break;
    case "STUMBLE":
      bar.beat(barrel, "X...X...", 1);
      bar.beat(lid, "..xo..xx", 0.9);
      bar.beat(knuckles, ".o.o.o.o", 0.8);
      bar.melody(horn, phrase, { volume: 0.9, shift });
      bar.melody(accordion, phrase, { volume: 0.55, shift: shift + 12 });
      break;
  }
  if (isLast && name !== "STUMBLE") bar.beat(lid, "........x.x.xxXX", 0.8);
  return bar.notes;
}

const instruments = [bass, horn, accordion, ...percussion];

export const track: Piece = {
  name: "track",
  instruments,
  beatsPerBar: 4,
  tempoAt: (bar) =>
    slowest + (fastest - slowest) * Math.min(1, bar / barsUntilFastest),
  harmonyAt: findHarmony,
  compose: composeBar,
};

const waitingChords = readChords("Gm Gm Eb D7");

/** While the game is explained, everybody only shuffles their feet. */
export const trackWaiting: Piece = {
  name: "track, waiting",
  instruments,
  beatsPerBar: 4,
  tempoAt: () => 112,
  harmonyAt: (bar) => waitingChords[bar % 4] ?? waitingChords[0]!,
  compose(number) {
    const bar = new Bar(number);
    const harmony = trackWaiting.harmonyAt(number);
    const next = trackWaiting.harmonyAt(number + 1);
    const isSecondHalf = number % 8 >= 4;
    bar.bass(number % 2 ? "R..R5.L." : "R..R....", harmony, next, 0.55);
    bar.beat(knuckles, "..x...x.", 0.9);
    bar.beat(chain, isSecondHalf ? "xoxoxoxo" : "..x...x.", 0.9);
    if (isSecondHalf) bar.chords(".....x..", harmony, 0.24);
    if (number % 4 === 3) bar.beat(lid, "......ox", 0.7);
    if (number % 8 === 5) bar.beat(pipe, "...x....");
    return bar.notes;
  },
};
