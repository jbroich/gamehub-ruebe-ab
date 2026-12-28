import { createRandom, drawFrom } from "../../../shared/random.ts";
import { Bar } from "./arrangement.ts";
import type { Instrument } from "./instrument.ts";
import {
  accordion,
  barrel,
  bass,
  bottles,
  broom,
  clarinet,
  crash,
  crate,
  guitar,
  horn,
  knuckles,
  lids,
  mutedTrumpet,
  pipe,
  toms,
  whistle,
} from "./instruments.ts";
import { findChord, transpose } from "./notation.ts";
import type { Harmony, Note, Piece } from "./piece.ts";
import { deal, idle, knock, story } from "./themes.ts";

// The night market: a lazy swing, a bass that walks and somebody who whistles. It
// comes in waves of about two minutes, and in between, nearly everybody has a
// drink, because this goes on for a whole evening.

export const barsPerSection = 8;
const tempo = 108;
const swingShare = 0.635;

const themes = { KNOCK: knock, STORY: story, DEAL: deal, IDLE: idle } as const;
type ThemeName = keyof typeof themes;

/**
 * How much is going on, section by section: 0 is hardly anything, from 3 on
 * there is a melody, and 4 is everybody at once. Every wave comes back down.
 */
const waves: readonly (readonly number[])[] = [
  [1, 3, 4, 2, 3, 1],
  [0, 2, 3, 4, 1],
  [1, 3, 2, 4, 1],
  [0, 3, 4, 1, 3, 4],
  [1, 2, 4, 2, 0],
];
/** Some waves are in another key, by how many notes higher. */
const keys: readonly number[] = [0, 5, -2, 3];
const tunes: readonly ThemeName[] = ["KNOCK", "STORY", "DEAL"];
/** The main tune belongs to whoever whistles, and the others take turns. */
const leads: readonly Instrument[] = [whistle, clarinet, mutedTrumpet];
const quietLeads: readonly Instrument[] = [bottles, guitar];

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
    let hasTune = false;
    for (const density of wave) {
      // Every wave begins with the main tune, or nobody would ever know it.
      if (density < 2) theme = "IDLE";
      else if (density > 2 && !hasTune) theme = "KNOCK";
      else theme = drawOther(tunes, theme);
      if (density < 2) lead = drawOther(quietLeads, lead);
      else if (density > 2 && !hasTune) lead = whistle;
      else lead = drawOther(leads, lead);
      hasTune ||= density > 2;
      groove = drawOther([0, 1, 2], groove);
      this.#sections.push({
        density,
        theme,
        lead,
        key,
        isShort: random() < 0.25,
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
  return transpose(findChord(chords, bar), key);
}

const bassLines = {
  sparse: ["R.......", "R.....5.", "R..R...."],
  usual: ["R...5...", "R..R5...", "R...5..L"],
  /** One step for every beat, and always on the way somewhere. */
  walking: ["R.3.5.L.", "R.5.8.L.", "R.3.5.8."],
} as const;

const grooves = {
  barrel: ["X...x...", "X..ox...", "X...x..o"],
  /** The second eighth comes late, so this is what makes it swing. */
  lids: ["x.xox.xo", "x.xox.xo", "o.x.o.xo"],
  crate: ["g.X..gX.", ".gX.g.Xg", "g.X.ggX."],
  broom: ["o.X.o.X.", "o.Xoo.X.", "o.X.o.Xo"],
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
  const bar = new Bar(number, { tempo, swing: swingShare });
  const isLast = position === barsPerSection - 1;
  const phrase = theme.melody[position] ?? [];
  const answer = theme.answers[position] ?? [];

  if (density === 0) {
    // Only the bass and somebody who does not want to go home yet.
    if (position % 2 === 0) bar.bass("R....5..", harmony, next, 0.6);
    bar.beat(broom, "..o...o.", 0.7);
    if (position % 4 === 3) bar.beat(knuckles, "...o..o.");
    if (position === 5) bar.beat(pipe, "....x...");
    bar.chords(guitar, position % 2 ? "......o." : "..o.....", harmony, {
      volume: 0.3,
      around: 57,
      length: 1.4,
      strum: 0.016,
    });
    bar.melody(lead, phrase, { volume: 0.36, shift: key });
    return bar.notes;
  }

  const lines =
    density === 1
      ? bassLines.sparse
      : density < 4
        ? bassLines.usual
        : bassLines.walking;
  const isTurning = isLast && density > 1;
  const line = isTurning ? "R.5.3.L." : pick(lines, groove + position);
  bar.bass(line, harmony, next, 0.7);
  bar.beat(lids, pick(grooves.lids, groove), density === 1 ? 0.6 : 0.95);
  bar.beat(knuckles, pick(grooves.knuckles, groove + position), 0.7);
  // Chop, on the second and the fourth beat, and an eighth before that.
  bar.chords(guitar, density < 4 ? "..x...x." : "..x..ox.", harmony, {
    volume: density === 1 ? 0.24 : 0.3,
    around: 60,
    length: 0.22,
    strum: 0.007,
  });

  if (density === 1) {
    bar.beat(broom, pick(grooves.broom, groove), 0.85);
    bar.melody(lead, phrase, { volume: 0.42, shift: key });
    bar.pad(accordion, harmony, { volume: 0.12, around: 60 });
    return bar.notes;
  }

  bar.beat(barrel, pick(grooves.barrel, groove), density === 2 ? 0.75 : 0.9);
  if (density === 4) {
    bar.beat(crate, pick(grooves.crate, groove + position), 0.85);
    if (position === 0) bar.beat(crash, "X.......", 0.8);
    if (position % 4 === 1) bar.beat(pipe, ".......x");
  } else bar.beat(broom, pick(grooves.broom, groove), 1.1);
  bar.pad(horn, harmony, { volume: density === 4 ? 0.17 : 0.13, around: 54 });

  if (density === 2) {
    // A breath for everybody who had a tune before.
    bar.melody(horn, answer, { volume: 0.7, shift: key, length: 0.6 });
    bar.chords(accordion, "...x..x.", harmony, { volume: 0.2, around: 64 });
  } else {
    const hasMelody = !isShort || position < 4 || position > 5;
    const volume = lead === whistle ? 0.72 : 0.78;
    if (hasMelody) bar.melody(lead, phrase, { volume, shift: key });
    if (density === 4) {
      bar.melody(horn, answer, { volume: 0.82, shift: key, length: 0.55 });
      // An octave below, as if the whole street knew it.
      bar.melody(accordion, phrase, { volume: 0.3, shift: key - 12 });
    } else if (position % 2 === 1) {
      bar.melody(bottles, answer, { volume: 0.4, shift: key + 12 });
    }
  }
  if (section.theme === "KNOCK" && isLast && density > 2) {
    // The two knocks at the back door. Everybody waits for them.
    bar.beat(knuckles, "....XX..", 2);
    bar.beat(crate, "....XX..", 0.7);
  } else if (isTurning)
    bar.toms(toms, pick(["......34", ".....2.4"], groove), 0.4);
  return bar.notes;
}

export const market: Piece = {
  name: "market",
  level: 0.73,
  instruments: [
    bass,
    whistle,
    clarinet,
    mutedTrumpet,
    horn,
    accordion,
    guitar,
    bottles,
    toms,
    barrel,
    crate,
    broom,
    lids,
    crash,
    knuckles,
    pipe,
  ],
  beatsPerBar: 4,
  tempoAt: () => tempo,
  harmonyAt: findHarmony,
  compose: composeBar,
};
