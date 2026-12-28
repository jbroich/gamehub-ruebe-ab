import { expect, test } from "vitest";
import { createMarketBellSounds } from "../../src/client/minigames/market-bell/sounds.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import type { MarketBellEvent } from "../../src/shared/minigames/market-bell.ts";
import { FakeSpeaker } from "./fake-audio.ts";

const start: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 0,
  seenStep: 0,
  pawns: [],
  winners: [],
};

function listen(log: MarketBellEvent[]) {
  const speaker = new FakeSpeaker();
  const sounds = createMarketBellSounds(() => log);
  let before = start;
  /** The own figure is always a bit ahead of what the player sees. */
  const show = (seenStep: number): string[] => {
    const now = { ...start, seenStep, step: seenStep + 6 };
    sounds.play(speaker, { now, before, own: 0 });
    before = now;
    return speaker.take();
  };
  return { show, sounds };
}

test("a signal is heard in the step in which it is to be seen, and once", () => {
  const { show } = listen([
    { step: 30, signal: "PAN" },
    { step: 60, signal: "BELL" },
    { step: 72, reason: "FASTER", winner: 1, milliseconds: 400 },
  ]);
  expect(show(29.8)).toEqual([]);
  expect(show(30.1)).toEqual(["Marktglocke pan"]);
  expect(show(30.6)).toEqual([]);
  expect(show(60)).toEqual(["Marktglocke bell"]);
  // The blow itself comes from the frame, like in every game.
  expect(show(73)).toEqual([]);
});

test("a round without a point says so", () => {
  const { show } = listen([
    { step: 30, signal: "HORN" },
    { step: 40, reason: "BOTH_FOOLED" },
  ]);
  expect(show(31)).toEqual(["Marktglocke horn"]);
  expect(show(41)).toEqual(["too expensive"]);
});

test("whoever comes back late hears no old bell", () => {
  const { show } = listen([{ step: 30, signal: "BELL" }]);
  expect(show(90)).toEqual([]);
});

test("there is no music, because everybody has to listen", () => {
  expect(listen([]).sounds.music).toBe("SILENCE");
});
