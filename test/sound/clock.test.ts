import { expect, test } from "vitest";
import { pitchOf, planTicks } from "../../src/client/sound/clock.ts";

test("the clock ticks in the last seconds, whenever the number changes", () => {
  expect(planTicks(10_000)).toEqual([
    { delayMs: 6000, secondsLeft: 4 },
    { delayMs: 7000, secondsLeft: 3 },
    { delayMs: 8000, secondsLeft: 2 },
    { delayMs: 9000, secondsLeft: 1 },
  ]);
});

test("whoever joins late only hears what is left", () => {
  expect(planTicks(2300).map(({ secondsLeft }) => secondsLeft)).toEqual([2, 1]);
  expect(planTicks(0)).toEqual([]);
});

test("every tick is higher than the one before", () => {
  const pitches = planTicks(9000).map(pitchOf);
  expect(pitches).toEqual(pitches.toSorted((one, other) => one - other));
  expect(new Set(pitches).size).toBe(pitches.length);
});
