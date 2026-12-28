import { describe, expect, test } from "vitest";
import { brawl } from "../../src/client/sound/music/brawl.ts";
import { chase } from "../../src/client/sound/music/chase.ts";
import { closing } from "../../src/client/sound/music/closing.ts";
import { stageMusic } from "../../src/client/sound/music/finale.ts";
import { bass, toms } from "../../src/client/sound/music/instruments.ts";
import type { Instrument } from "../../src/client/sound/music/instrument.ts";
import { kitchen } from "../../src/client/sound/music/kitchen.ts";
import {
  barsPerSection,
  findSection,
  market,
} from "../../src/client/sound/music/market.ts";
import { nerves } from "../../src/client/sound/music/nerves.ts";
import {
  readChords,
  readMelody,
  readPitch,
  readRhythm,
  swing,
  transpose,
} from "../../src/client/sound/music/notation.ts";
import type {
  Note,
  Piece,
  Urgency,
} from "../../src/client/sound/music/piece.ts";
import { sneak } from "../../src/client/sound/music/sneak.ts";
import { work } from "../../src/client/sound/music/work.ts";

const pieces: readonly Piece[] = [
  market,
  chase,
  sneak,
  brawl,
  work,
  kitchen,
  nerves,
  ...stageMusic,
  closing,
];
/** More than anybody ever hears of it in one session. */
const barCountOf = ({ barCount = 300 }: Piece) => barCount;
const barsOf = (piece: Piece) =>
  Array.from({ length: barCountOf(piece) }, (_, bar) => bar);

/** They have no harmony, although some of them are larger than others. */
const isPercussion = (instrument: Instrument) =>
  instrument.isPercussion || instrument === toms;
const nameOf = ({ pitch }: Note) => pitch % 12;

/** Beats are played a little late, on purpose. */
const lateness = 0.02;
const isAt = (note: Note, beat: number) =>
  note.at >= beat && note.at < beat + lateness;

/** All notes that are no percussion, one after the other for each instrument. */
function findVoices(
  piece: Piece,
  urgency: Urgency,
): Map<Instrument, (Note & { bar: number })[]> {
  const voices = new Map<Instrument, (Note & { bar: number })[]>();
  for (const bar of barsOf(piece)) {
    for (const note of piece.compose(bar, urgency)) {
      // Short chords in between only support whoever has a line.
      if (isPercussion(note.instrument) || note.beats < 0.3) continue;
      const voice = voices.get(note.instrument) ?? [];
      voice.push({ ...note, bar });
      voices.set(note.instrument, voice);
    }
  }
  return voices;
}

const urgencies: readonly Urgency[] = ["WAITING", "PLAYING", "URGENT"];

describe.each(
  pieces.flatMap((piece) =>
    urgencies.map((urgency) => [piece.name, urgency, piece] as const),
  ),
)("%s %s", (_, urgency, piece) => {
  const bars = barsOf(piece);

  test("the bass begins every chord with a note that belongs to it", () => {
    let roots = 0;
    let count = 0;
    for (const bar of bars) {
      const { chord, root } = piece.harmonyAt(bar, urgency);
      const first = piece
        .compose(bar, urgency)
        .find((note) => note.instrument === bass && isAt(note, 0));
      if (!first) continue;
      count++;
      expect(chord).toContain(nameOf(first));
      if (nameOf(first) === root) roots++;
    }
    expect(roots / count).toBeGreaterThan(0.5);
  });

  test("whatever is held belongs to the chord or leads into it", () => {
    for (const voice of findVoices(piece, urgency).values()) {
      for (const [index, note] of voice.entries()) {
        const { chord, scale, name } = piece.harmonyAt(note.bar, urgency);
        if (chord.includes(nameOf(note))) continue;
        const where = `${note.instrument.name} plays ${note.pitch} over ${name} in bar ${note.bar}`;
        const isInScale = scale.includes(nameOf(note));
        // Only very short notes and those of the bass may come from outside.
        const isShort = note.beats <= 0.5;
        const isBass = note.instrument === bass;
        expect(isShort || isBass || isInScale, where).toBe(true);
        // Some are ahead of their time and belong to the next chord.
        const { chord: nextChord } = piece.harmonyAt(note.bar + 1, urgency);
        const isEarly = note.at + note.beats > piece.beatsPerBar - 0.2;
        if (isEarly && nextChord.includes(nameOf(note))) continue;
        const next = voice
          .slice(index + 1)
          .find(({ bar, at }) => bar > note.bar || at > note.at + lateness);
        if (!next) continue;
        // Everything else has to go on to a note close by. The bass may do
        // that in another octave.
        const distance = Math.abs(next.pitch - note.pitch) % 12;
        const closest = Math.min(distance, 12 - distance);
        const farthest = isInScale && !isBass ? 4 : 1;
        expect(closest, where).toBeLessThanOrEqual(farthest);
      }
    }
  });

  test("strong beats sound like the chord", () => {
    let fitting = 0;
    let count = 0;
    for (const voice of findVoices(piece, urgency).values()) {
      for (const note of voice) {
        if (!isAt(note, 0) && !isAt(note, 2)) continue;
        count++;
        const { chord } = piece.harmonyAt(note.bar, urgency);
        if (chord.includes(nameOf(note))) fitting++;
      }
    }
    expect(fitting / count).toBeGreaterThan(0.9);
  });

  test("everybody can play their notes, and nobody plays too loud", () => {
    for (const bar of bars) {
      for (const note of piece.compose(bar, urgency)) {
        expect(piece.instruments).toContain(note.instrument);
        expect(() => note.instrument.find(note.pitch)).not.toThrow();
        expect(note.at).toBeGreaterThanOrEqual(0);
        expect(note.at).toBeLessThan(piece.beatsPerBar);
        expect(note.volume).toBeLessThanOrEqual(1.2);
      }
    }
  });

  test("the same bar always has the same notes", () => {
    expect(piece.compose(5, urgency)).toEqual(piece.compose(5, urgency));
  });
});

describe("the music of the map", () => {
  const minutes = 20;
  const barSeconds = (4 * 60) / market.tempoAt(0);
  const sections = Array.from(
    { length: Math.ceil((minutes * 60) / (barSeconds * barsPerSection)) },
    (_, index) => findSection(index * barsPerSection),
  );
  const sectionSeconds = barSeconds * barsPerSection;

  test("thins out and comes back, again and again", () => {
    const isThin = ({ density }: (typeof sections)[number]) => density <= 1;
    const isFull = ({ density }: (typeof sections)[number]) => density === 4;
    for (const isWanted of [isThin, isFull]) {
      let since = 0;
      let longest = 0;
      for (const section of sections) {
        since = isWanted(section) ? 0 : since + sectionSeconds;
        longest = Math.max(longest, since);
      }
      expect(longest).toBeLessThan(170);
    }
  });

  test("nobody plays a melody most of the time", () => {
    const withMelody = sections.filter(({ density }) => density >= 3).length;
    expect(withMelody / sections.length).toBeGreaterThan(0.3);
    expect(withMelody / sections.length).toBeLessThan(0.6);
  });

  test("never plays the same section twice in a row", () => {
    const contentOf = (index: number) =>
      Array.from({ length: barsPerSection }, (_, bar) =>
        market
          .compose(index * barsPerSection + bar)
          .map(({ at, instrument, pitch }) =>
            [at.toFixed(1), instrument.name, pitch].join(),
          ),
      ).join();
    const contents = sections.map((_, index) => contentOf(index));
    for (const [index, content] of contents.entries()) {
      expect(contents.slice(Math.max(0, index - 4), index)).not.toContain(
        content,
      );
    }
    expect(new Set(contents).size / contents.length).toBeGreaterThan(0.8);
  });

  test("uses all keys, tunes and leads", () => {
    expect(new Set(sections.map(({ key }) => key)).size).toBe(4);
    expect(new Set(sections.map(({ theme }) => theme)).size).toBe(4);
    expect(new Set(sections.map(({ lead }) => lead)).size).toBe(5);
  });
});

describe("the notation", () => {
  test("knows notes", () => {
    expect(["C4", "A4", "Bb3", "F#5"].map(readPitch)).toEqual([60, 69, 58, 78]);
    expect(() => readPitch("H4")).toThrow();
  });

  test("reads how long notes are held", () => {
    expect(readMelody("D4 . - F4 | - A4 . .")).toEqual([
      [
        { at: 0, beats: 1, pitch: 62 },
        { at: 1.5, beats: 0.5, pitch: 65 },
      ],
      [{ at: 0.5, beats: 1.5, pitch: 69 }],
    ]);
    expect(() => readMelody("- . D4")).toThrow();
  });

  test("reads rhythms", () => {
    expect(readRhythm("X...o...")).toEqual([
      { at: 0, volume: 1 },
      { at: 2, volume: 0.45 },
    ]);
    expect(() => readRhythm("X?")).toThrow();
  });

  test("knows chords and moves them", () => {
    const [chord] = readChords("Dm");
    if (!chord) throw new Error("There should be one");
    expect(chord).toMatchObject({ root: 2, chord: [2, 5, 9] });
    expect(transpose(chord, 5)).toMatchObject({ root: 7, chord: [7, 10, 2] });
    expect(transpose(chord, -3)).toMatchObject({ root: 11 });
    expect(() => readChords("Dsus")).toThrow();
  });

  test("lets every second eighth come late", () => {
    expect([0, 0.5, 1, 1.5].map((at) => swing(at, 0.6))).toEqual([
      0, 0.6, 1, 1.6,
    ]);
    expect(swing(0.25, 0.5)).toBe(0.25);
  });
});

test("melodies have as many bars as chords", () => {
  for (const piece of pieces) {
    for (const bar of barsOf(piece)) {
      expect(() => piece.harmonyAt(bar)).not.toThrow();
    }
  }
});
