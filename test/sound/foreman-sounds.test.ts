import { expect, test } from "vitest";
import { createForemanSounds } from "../../src/client/minigames/foreman/sounds.ts";
import {
  createForemanPawns,
  Shift,
  shiftSteps,
} from "../../src/shared/minigames/foreman.ts";
import { listenToGame } from "./listen-to-game.ts";

const figureCount = 4;
const pawns = createForemanPawns(figureCount);

function open() {
  const shift = new Shift(figureCount);
  const sounds = createForemanSounds(shift);
  return { shift, sounds, show: listenToGame(sounds, pawns) };
}

test("something is heard when a cabin lets go of it and when it lands", () => {
  const { shift, show } = open();
  expect(show({ step: 10 }).loops).toEqual(["conveyor belt"]);
  shift.drop(0, 1, false, 11);
  expect(show({ step: 12 }).names).toEqual(["Schichtleiter lets go"]);
  const heard: string[] = [];
  let landedAt = 0;
  for (let step = 13; step < 60; step++) {
    const { names } = show({ step });
    if (names.length > 0) landedAt = step;
    heard.push(...names);
  }
  expect(heard).toEqual(["crate lands"]);
  expect(shift.thingsAt(landedAt)[0]?.y).toBe(0);
  expect(shift.thingsAt(landedAt - 1)[0]?.y).toBeGreaterThan(0);
});

test("whatever already lies on the belt makes no sound for a new page", () => {
  const shift = new Shift(figureCount);
  shift.drop(0, 1, false, 5);
  const show = listenToGame(createForemanSounds(shift), pawns);
  expect(show({ step: 12 }).names).toEqual([]);
});

test("the hooter only sounds if somebody made it to the end", () => {
  const { show } = open();
  show({ step: shiftSteps - 1 });
  expect(show({ step: shiftSteps }).names).toEqual([
    "Schichtleiter end of the shift",
  ]);
  const early = open();
  early.shift.stopAt(300);
  early.show({ step: 299 });
  expect(early.show({ step: 300 }).names).toEqual(["belt stops"]);
  expect(early.show({ step: 301 }).loops).toEqual([]);
});

test("only the crew walks", () => {
  const { sounds, shift } = open();
  const { hasSteps } = sounds;
  if (typeof hasSteps !== "function") throw new Error("It depends on who");
  expect(hasSteps(0)).toBe(false);
  expect(hasSteps(shift.leaderCount)).toBe(true);
});
