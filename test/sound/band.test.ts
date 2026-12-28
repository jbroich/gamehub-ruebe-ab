import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Mixer } from "../../src/client/sound/mixer.ts";
import { closing } from "../../src/client/sound/music/closing.ts";
import { Instrument } from "../../src/client/sound/music/instrument.ts";
import { market } from "../../src/client/sound/music/market.ts";
import {
  findChord,
  readChords,
} from "../../src/client/sound/music/notation.ts";
import type { Piece } from "../../src/client/sound/music/piece.ts";
import { FakeAudioContext, recordSilence } from "./fake-audio.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const whistle = new Instrument({
  name: "whistle",
  seconds: 0.4,
  range: [60, 72],
  release: 0.1,
  build() {},
});
const chords = readChords("C");

/** One note per beat, a second each. Every bar has a pitch of its own. */
const createPiece = (name: string, barCount?: number): Piece => ({
  name,
  instruments: [whistle],
  beatsPerBar: 4,
  barCount,
  tempoAt: () => 60,
  harmonyAt: (bar) => findChord(chords, bar),
  compose: (bar) =>
    [0, 1, 2, 3].map((at) => ({
      at,
      beats: 0.2,
      instrument: whistle,
      pitch: 60 + (bar % 12),
      volume: 1,
    })),
});

const organ = new Instrument({
  name: "organ",
  seconds: 5,
  range: [60, 60],
  build() {},
});
/** Every note lasts longer than its bar, so there is always one to listen to. */
const drone: Piece = {
  ...createPiece("drone"),
  instruments: [organ],
  compose: () => [{ at: 0, beats: 4, instrument: organ, pitch: 60, volume: 1 }],
};

async function open({ effects = 1 } = {}) {
  const context = new FakeAudioContext();
  const mixer = new Mixer({
    createContext: () => context.toContext(),
    volumes: { music: 1, effects, isMuted: false },
    now: () => context.currentTime * 1000,
    record: recordSilence,
  });
  mixer.wake();
  await vi.advanceTimersByTimeAsync(0);
  const heard = new Set<number>();
  /** Time passes in small steps, like on a page. */
  async function pass(seconds: number, stepSeconds = 0.1): Promise<void> {
    for (let time = 0; time < seconds; time += stepSeconds) {
      context.pass(stepSeconds);
      await vi.advanceTimersByTimeAsync(stepSeconds * 1000);
      for (const source of context.sources) heard.add(source.startsAt);
    }
  }
  /** How loud the music is that sounds right now. */
  const listen = () =>
    context.sources
      .filter(({ startsAt }) => startsAt <= context.currentTime)
      .reduce((sum, source) => sum + context.volumeOf(source), 0);
  /** When a note begins, in the order of time. */
  const listNotes = () => [...heard].sort((one, other) => one - other);
  return { mixer, context, pass, listen, listNotes };
}

test("bars follow each other without a gap", async () => {
  const { mixer, pass, listNotes } = await open();
  mixer.requestMusic({ piece: createPiece("steady") });
  await pass(60);
  const notes = listNotes();
  expect(notes.length).toBeGreaterThan(55);
  for (const [index, note] of notes.entries()) {
    if (index > 0) expect(note - (notes[index - 1] ?? 0)).toBeCloseTo(1, 6);
  }
});

test("a page that is blocked for a moment does not lose the beat", async () => {
  const { mixer, pass, listNotes } = await open();
  mixer.requestMusic({ piece: createPiece("steady") });
  await pass(5);
  // Building a scene, for example.
  await pass(2, 2);
  await pass(5);
  const notes = listNotes();
  for (const [index, note] of notes.entries()) {
    if (index > 0) expect(note - (notes[index - 1] ?? 0)).toBeCloseTo(1, 6);
  }
});

test("a piece goes on where it was interrupted", async () => {
  const { mixer, context, pass } = await open();
  const composed: string[] = [];
  const watch = (piece: Piece): Piece => ({
    ...piece,
    compose: (bar) => {
      composed.push(`${piece.name} ${bar}`);
      return piece.compose(bar);
    },
  });
  mixer.requestMusic({ piece: watch(createPiece("map")) });
  await pass(20);
  const last = Number(composed.at(-1)?.split(" ")[1]);
  expect(last).toBeGreaterThan(3);
  const leave = mixer.requestMusic({
    piece: watch(createPiece("game")),
    fromBar: 0,
    isInFront: true,
  });
  await pass(9);
  expect(composed).toContain("game 0");
  // Whoever asks later does not get in front of the game.
  mixer.requestMusic({ piece: watch(createPiece("other")) })();
  await pass(1);
  // Once to know what has to be recorded, and once to play it.
  expect(composed.filter((bar) => bar === "game 0")).toHaveLength(2);
  composed.length = 0;
  leave();
  await pass(1);
  expect(composed[0]).toBe(`map ${last}`);
  expect(context.state).toBe("running");
});

test("without a piece, it is quiet soon", async () => {
  const { mixer, context, pass, listen } = await open();
  const nodeCount = context.nodeCount;
  const leave = mixer.requestMusic({ piece: drone });
  await pass(5.5);
  expect(listen()).toBeGreaterThan(0.3);
  leave();
  await pass(2);
  expect(listen()).toBeLessThan(0.02);
  await pass(5);
  expect(context.sources).toHaveLength(0);
  expect(context.nodeCount).toBe(nodeCount);
});

test("a piece with an end stops there", async () => {
  const { mixer, pass, listNotes } = await open();
  mixer.requestMusic({ piece: createPiece("short", 2), fromBar: 0 });
  await pass(30);
  expect(listNotes()).toHaveLength(8);
});

test("the music steps back for something important", async () => {
  // Only the music is to be heard here.
  const { mixer, pass, listen } = await open({ effects: 0 });
  const alarm = {
    name: "alarm",
    seconds: 1,
    level: "SIGNAL",
    isImportant: true,
    build() {},
  } as const;
  mixer.prepare([alarm]);
  mixer.requestMusic({ piece: drone, fromBar: 0 });
  await pass(5.5);
  const usual = listen();
  // Two of them overlap, and it has to wait for the second one.
  mixer.play(alarm);
  await pass(0.6);
  mixer.play(alarm);
  await pass(0.6);
  expect(listen()).toBeLessThan(0.5 * usual);
  await pass(3);
  expect(listen()).toBeGreaterThan(0.95 * usual);
});

test("a whole session of music leaves nothing behind", async () => {
  const { mixer, context, pass } = await open();
  const nodeCount = context.nodeCount;
  const leave = mixer.requestMusic({ piece: market });
  await pass(20);
  const playing = context.nodeCount;
  await pass(20 * 60, 0.2);
  // As many as at the beginning, give or take how much is going on.
  expect(context.nodeCount).toBeLessThan(playing + 200);
  leave();
  mixer.requestMusic({ piece: closing, fromBar: 0 });
  await pass(40);
  expect(context.sources).toHaveLength(0);
  // The stage of the last piece stays until there is another one.
  expect(context.nodeCount).toBeLessThan(nodeCount + 60);
});
