import { createRandom, drawFrom } from "../../../shared/random.ts";
import { Bar } from "./arrangement.ts";
import type { Instrument } from "./instrument.ts";
import {
  accordion,
  barrel,
  bass,
  bottles,
  chain,
  crate,
  horn,
  knuckles,
  lid,
  percussion,
  pipe,
} from "./instruments.ts";
import {
  type PhraseNote,
  readChords,
  readMelody,
  swing,
  transpose,
} from "./notation.ts";
import type { Harmony, Note, Piece } from "./piece.ts";

// The night market: a rough shuffle that nobody has to listen to. It comes in
// waves of about two minutes. Most of the time, there is no melody at all.

export const barsPerSection = 8;
const swingShare = 0.62;

interface Theme {
  readonly chords: readonly Harmony[];
  readonly melody: readonly (readonly PhraseNote[])[];
  /** Whatever somebody else throws in while the melody breathes. */
  readonly answers: readonly (readonly PhraseNote[])[];
}

const themes = {
  /** Two steps forward, and then nobody saw anything. */
  SHIFT: {
    chords: readChords("Dm Dm A7 A7 Dm Gm A7 Dm"),
    melody: readMelody(
      `- D4 . F4 - E4 D4 - | A3 . - - - - - - |
       - C#4 . E4 - G4 E4 - | C#4 . A3 - - - - - |
       - D4 . F4 - A4 G#4 A4 | Bb4 . . G4 - D4 - - |
       E4 F4 E4 C#4 - A3 - - | D4 . - - - - - -`,
    ),
    answers: readMelody(
      `- - - - - - - - | - - - A4 - F4 D4 - |
       - - - - - - - - | - - - - E4 G4 - E4 |
       - - - - - - - - | - - - - - - G4 A4 |
       - - - - - - - G4 | - - F4 - D4 - - -`,
    ),
  },
  /** Somebody tells a long story that is not true. */
  STORY: {
    chords: readChords("Gm Dm Eb A7 Gm Dm Bb9 A7"),
    melody: readMelody(
      `D5 . . Bb4 . . G4 . | A4 . . . F4 . - - |
       G4 . . Bb4 . . Eb5 . | C#5 . . . A4 . - - |
       Bb4 . A4 . G4 . D4 . | F4 . . . A4 . - - |
       Ab4 . F4 . D4 . F4 . | E4 . . C#4 . . - -`,
    ),
    answers: readMelody(
      `- - - - - - - - | - - - - - - D4 F4 |
       - - - - - - - - | - - - - - - E4 G4 |
       - - - - - - - - | - - - - - - F4 D4 |
       - - - - - - - - | - - - - - - A3 -`,
    ),
  },
  /** For a moment, business is good. */
  DEAL: {
    chords: readChords("F C9 Dm A7 Gm Dm A7 Dm"),
    melody: readMelody(
      `C4 - C4 - F4 . A4 - | G4 . . E4 - - - - |
       D4 - D4 - F4 . A4 - | G4 . . E4 - C#4 - - |
       D4 . G4 . Bb4 . - - | A4 . F4 . D4 . - - |
       - E4 G4 E4 C#4 - E4 - | D4 . - D4 - - - -`,
    ),
    answers: readMelody(
      `- - - - - - - - | - - - - C4 - E4 - |
       - - - - - - - - | - - - - - - - A4 |
       - - - - - - G4 F4 | - - - - - - F4 E4 |
       - - - - - - - - | - - - - A3 - D4 -`,
    ),
  },
  /** Nothing happens. A bottle rolls away. */
  LULL: {
    chords: readChords("Dm Dm Bb9 A7 Dm Dm Bb9 A7"),
    melody: readMelody(
      `- - - A5 - - - - | - - - - - - - - |
       - - - F5 - D5 - - | - - - - - - - - |
       - - - - - A5 - F5 | - - - - - - - - |
       - - Ab5 - F5 - - - | E5 - - - - - - -`,
    ),
    answers: readMelody(
      `- - - - - - - - | - - - - - - - - | - - - - - - - - |
       - - - - - - - - | - - - - - - - - | - - - - - - - - |
       - - - - - - - - | - - - - - - - -`,
    ),
  },
  /** Nothing happens either, but at the other end of the street. */
  RAIN: {
    chords: readChords("Dm Gm Dm A7 Dm Gm Eb A7"),
    melody: readMelody(
      `- - - - - D5 - F5 | - - - - - - - - |
       - - - - - - - - | - - - E5 - C#5 - - |
       - - A5 - - - - - | - - - - - G5 - D5 |
       - - - - - - - - | - - - A5 - - G5 -`,
    ),
    answers: readMelody(
      `- - - - - - - - | - - - - - - - - | - - - - - - - - |
       - - - - - - - - | - - - - - - - - | - - - - - - - - |
       - - - - - - - - | - - - - - - - -`,
    ),
  },
} as const satisfies Record<string, Theme>;
type ThemeName = keyof typeof themes;

/**
 * How much is going on, section by section: 0 is hardly anything, from 3 on
 * there is a melody, and 4 is everybody at once. Every wave comes back down.
 */
const waves: readonly (readonly number[])[] = [
  [1, 2, 3, 4, 3, 1],
  [0, 1, 3, 4, 2],
  [1, 3, 2, 4, 1],
  [0, 2, 3, 1, 4, 3],
  [1, 2, 4, 2, 0],
];
/** Some waves are in another key, by how many notes higher. */
const keys: readonly number[] = [0, 5, -2, 3];
const tunes: readonly ThemeName[] = ["SHIFT", "STORY", "DEAL"];
const lulls: readonly ThemeName[] = ["LULL", "RAIN"];
const leads: readonly Instrument[] = [horn, accordion];

export interface Section {
  readonly density: number;
  readonly theme: ThemeName;
  readonly lead: Instrument;
  readonly key: number;
  /** Only the first half of the melody, the rest is left to the others. */
  readonly isShort: boolean;
  /** Which one of the rhythms */
  readonly groove: number;
}

/** Decides what comes next, but only once. */
class SetList {
  readonly #sections: Section[] = [];
  readonly #random = createRandom(1933);
  #wave: readonly number[] | undefined;

  find(index: number): Section {
    while (this.#sections.length <= index) this.#planWave();
    const section = this.#sections[index];
    if (!section) throw new RangeError(`There is no section ${index}`);
    return section;
  }

  #planWave(): void {
    const random = this.#random;
    /** Never the same twice in a row. */
    const drawOther = <Item>(items: readonly Item[], used?: Item): Item =>
      drawFrom(
        random,
        items.filter((item) => item !== used),
      );
    const last = this.#sections.at(-1);
    // The first one starts softly and in the main key, because the game does so.
    const [first = []] = waves;
    const wave = this.#wave ? drawOther(waves, this.#wave) : first;
    const key = last ? drawOther(keys, last.key) : 0;
    this.#wave = wave;
    let { theme, lead, groove }: Partial<Section> = last ?? {};
    let lull = this.#sections.findLast(({ density }) => density < 2)?.theme;
    for (const density of wave) {
      if (density < 2) theme = lull = drawOther(lulls, lull);
      else theme = drawOther(tunes, theme);
      lead = density < 2 ? bottles : drawOther(leads, lead);
      groove = drawOther([0, 1, 2], groove);
      this.#sections.push({
        density,
        theme,
        lead,
        key,
        isShort: random() < 0.4,
        groove,
      });
    }
  }
}

const setList = new SetList();

export function findSection(bar: number): Section {
  return setList.find(Math.floor(bar / barsPerSection));
}

function findHarmony(bar: number): Harmony {
  const { theme, key } = findSection(bar);
  const { chords } = themes[theme];
  return transpose(chords[bar % barsPerSection] ?? chords[0]!, key);
}

const bassLines = {
  sparse: ["R.......", "R.....5.", "R..R...."],
  usual: ["R...5...", "R..R5...", "R...5..L"],
  busy: ["R.5.3.L.", "R..R5.L.", "R.3.5.L."],
} as const;

const grooves = {
  barrel: ["X...x...", "X..ox...", "X...x..o"],
  chain: ["x.x.x.x.", "xoxoxoxo", "..x...x."],
  crate: ["..X...X.", "..X...Xo", "..X..oX."],
  knuckles: ["...o..x.", "o..x..o.", "...x.o.."],
} as const;

const pick = <Item>(items: readonly Item[], index: number): Item =>
  items[index % items.length] as Item;

function composeBar(number: number): readonly Note[] {
  const section = findSection(number);
  const { density, lead, key, isShort, groove } = section;
  const position = number % barsPerSection;
  const theme = themes[section.theme];
  const harmony = findHarmony(number);
  const next = findHarmony(number + 1);
  const bar = new Bar(number);
  const isLast = position === barsPerSection - 1;

  if (density === 0) {
    if (position % 2 === 0) bar.bass("R....5..", harmony, next, 0.5);
    if (position % 4 === 3) bar.beat(knuckles, "...o..o.");
    if (position === 5) bar.beat(pipe, "....x...");
    if (position % 2 === 1) {
      bar.beat(chain, "..o...o.", 0.8);
      // Whoever has the accordion on their lap is breathing in their sleep.
      bar.drone(accordion, harmony, 0.16);
    }
  } else {
    const lines =
      density === 1
        ? bassLines.sparse
        : density < 4 || position % 2 === 0
          ? bassLines.usual
          : bassLines.busy;
    const line = isLast && density > 1 ? "R...5.L." : pick(lines, groove);
    bar.bass(line, harmony, next, density === 1 ? 0.52 : 0.58);
    bar.beat(chain, pick(grooves.chain, groove + (position >> 2)), 0.9);
    bar.beat(knuckles, pick(grooves.knuckles, groove + position));
  }
  if (density >= 2) {
    bar.beat(barrel, pick(grooves.barrel, groove), density === 2 ? 0.7 : 0.9);
    const isOffbeat = groove === 1 && density < 4;
    bar.chords(isOffbeat ? ".o.x.o.x" : "..x...x.", harmony, 0.24);
  }
  if (density === 4) {
    bar.beat(crate, pick(grooves.crate, groove + position), 0.85);
    if (position % 4 === 1) bar.beat(pipe, ".......x");
  }
  if (isLast && density >= 2) {
    // Something falls over, and the next section begins.
    bar.beat(lid, pick([".....x.x", "......xx", "....x.x."], groove), 0.7);
  }

  const phrase = theme.melody[position] ?? [];
  const answer = theme.answers[position] ?? [];
  if (density < 2) {
    // Two bottles in a row would already be a tune.
    if (position < 4 || density === 1) {
      bar.melody(bottles, phrase, { volume: 0.5, shift: key });
    }
  } else if (density >= 3) {
    const hasMelody = !isShort || position < 4 || position > 5;
    if (hasMelody) {
      const volume = lead === horn ? 1 : 0.85;
      bar.melody(lead, phrase, { volume, shift: key });
    }
    if (density === 4) {
      const other = lead === horn ? accordion : horn;
      const volume = other === horn ? 0.7 : 0.6;
      bar.melody(other, answer, { volume, shift: key });
    }
  } else if (position % 4 === 3) {
    bar.melody(bottles, answer, { volume: 0.42, shift: key + 12 });
  }
  return bar.notes.map((note) => ({ ...note, at: swing(note.at, swingShare) }));
}

export const market: Piece = {
  name: "market",
  instruments: [bass, horn, accordion, bottles, ...percussion],
  beatsPerBar: 4,
  tempoAt: () => 94,
  harmonyAt: findHarmony,
  compose: composeBar,
};
