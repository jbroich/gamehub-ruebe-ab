import { Bar } from "./arrangement.ts";
import {
  accordion,
  barrel,
  bass,
  broom,
  claps,
  clarinet,
  crash,
  crate,
  guitar,
  horn,
  knuckles,
  lids,
  mutedTrumpet,
  piano,
  toms,
  trumpet,
  whistle,
} from "./instruments.ts";
import { readChords, readMelody } from "./notation.ts";
import type { Harmony, Piece } from "./piece.ts";

// On the stage, after every game. Whoever has won hears another band than whoever
// has lost. But both may sit in the same room, so both play over the same chords,
// in the same tempo, and knock twice at the same time. Meanwhile, recordings
// play instead of both, see `files/README.md`.

const tempo = 146;

interface Length {
  readonly chords: readonly Harmony[];
  /** Which bar of the written music comes when. */
  readonly bars: readonly number[];
}
const whole: Length = { chords: readChords("D A9 D"), bars: [0, 1, 2] };
/** A duel is over sooner, and has no time for the tune in the middle. */
const duel: Length = { chords: readChords("D D"), bars: [0, 2] };
const lastBar = 2;

const winner = {
  top: readMelody(
    `D5 D5 D5 F#5 . D5 F#5 A5 | G5 . E5 G5 - C#5 . E5 | F#5 . . . D5 D5 - -`,
  ),
  low: readMelody(
    `A4 A4 A4 D5 . A4 D5 F#5 | E5 . C#5 E5 - A4 . C#5 | A4 . . . F#4 F#4 - -`,
  ),
};
/** The shoulders go down, one note after the other. */
const loser = {
  top: readMelody(
    `A4 . A4 G#4 A4 F#4 F#4 . | G4 . G4 F#4 E4 . C#4 . | D4 . . . D4 D4 - -`,
  ),
  low: readMelody(
    `F#4 . . . D4 . . . | E4 . . . C#4 . . . | A3 . . . F#3 F#3 - -`,
  ),
};

function findHarmony({ chords }: Length, bar: number): Harmony {
  const harmony = chords[Math.min(bar, chords.length - 1)];
  if (!harmony) throw new RangeError(`Bar ${bar} has no chord`);
  return harmony;
}

const createForm = (length: Length) => ({
  beatsPerBar: 4,
  barCount: length.bars.length,
  tempoAt: () => tempo,
  harmonyAt: (bar: number) => findHarmony(length, bar),
});

function celebrate(length: Length): Piece {
  return {
    name: "winning",
    level: 0.76,
    instruments: [
      bass,
      trumpet,
      horn,
      whistle,
      piano,
      guitar,
      accordion,
      toms,
      barrel,
      crate,
      claps,
      lids,
      crash,
    ],
    ...createForm(length),
    compose(number) {
      const written = length.bars[number] ?? lastBar;
      const bar = new Bar(number, { tempo, swing: 0.58 });
      const harmony = findHarmony(length, number);
      const next = findHarmony(length, number + 1);
      const top = winner.top[written] ?? [];
      const low = winner.low[written] ?? [];
      bar.melody(trumpet, top, { volume: 0.95, length: 0.82 });
      bar.melody(horn, low, { volume: 0.75, length: 0.82 });
      if (written > 0) {
        bar.melody(whistle, top, { volume: 0.5, shift: 12 });
        bar.pad(accordion, harmony, { volume: 0.18, around: 62 });
      }
      if (written === lastBar) {
        bar.beat(crash, "X.......");
        bar.beat(barrel, "X...XX..", 1);
        bar.beat(crate, "....XX..", 1);
        bar.beat(claps, "....XX..", 1);
        bar.bass("R...RR..", harmony, harmony, 0.8);
        bar.chords(piano, "X...XX..", harmony, { volume: 0.42, around: 66 });
        return bar.notes;
      }
      if (written === 0) bar.beat(crash, "X.......", 0.9);
      bar.bass(written === 0 ? "R...R.5." : "R.3.5.L.", harmony, next, 0.76);
      bar.beat(barrel, "X..xX..x", 1);
      bar.beat(crate, "x.x.x.oxX.o.xoxX", 0.85);
      bar.beat(claps, "..X...X.", 0.8);
      bar.beat(lids, "x.xox.xo", 1);
      bar.chords(piano, "..x...x.", harmony, { volume: 0.4, around: 64 });
      bar.chords(guitar, "..x...x.", harmony, {
        volume: 0.24,
        around: 60,
        strum: 0.006,
      });
      if (written === 1) bar.toms(toms, "........1.223344", 0.6);
      return bar.notes;
    },
  };
}

function shrug(length: Length): Piece {
  return {
    name: "losing",
    level: 0.62,
    instruments: [
      bass,
      mutedTrumpet,
      clarinet,
      accordion,
      guitar,
      broom,
      knuckles,
      barrel,
    ],
    ...createForm(length),
    compose(number) {
      const written = length.bars[number] ?? lastBar;
      const bar = new Bar(number, { tempo, swing: 0.58 });
      const harmony = findHarmony(length, number);
      const next = findHarmony(length, number + 1);
      bar.melody(mutedTrumpet, loser.top[written] ?? [], { volume: 0.9 });
      bar.melody(clarinet, loser.low[written] ?? [], { volume: 0.55 });
      bar.pad(accordion, harmony, { volume: 0.2, around: 57 });
      if (written === lastBar) {
        bar.bass("R...RR..", harmony, harmony, 0.7);
        bar.beat(knuckles, "....XX..", 1.6);
        bar.beat(barrel, "x...xx..", 0.6);
        return bar.notes;
      }
      bar.bass("R...5...", harmony, next, 0.7);
      bar.beat(broom, "o.X.o.X.", 1);
      bar.beat(barrel, "x...x...", 0.7);
      bar.chords(guitar, "..x...x.", harmony, {
        volume: 0.28,
        around: 58,
        strum: 0.012,
      });
      return bar.notes;
    },
  };
}

export const winning = celebrate(whole);
/** The recording leaves out its first bar. */
export const winningDuel: Piece = { ...celebrate(duel), tapeFrom: 1.43 };
export const losing = shrug(whole);
export const losingDuel = shrug(duel);

/** All of them, to be recorded before anybody has won. */
export const stageMusic = [winning, winningDuel, losing, losingDuel] as const;

/** So long the longer ones take, with whatever rings after the last knock. */
export const winningSeconds = (whole.bars.length * 4 * 60) / tempo + 0.3;
