import { expect, test } from "vitest";
import { bottleHunt } from "../src/server/minigames/bottle-hunt.ts";
import {
  type BottleHuntDetails,
  findLoad,
} from "../src/shared/minigames/bottle-hunt.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findAverage,
  findShareOfTurns,
  playCrowds,
} from "./crowd.ts";

test("towers grow, machines jam now and then, and it stays open", () => {
  const games = playCrowds(bottleHunt, 24);
  const highest = games.map(({ states }) =>
    Math.max(...states.flatMap((pawns) => pawns.map(findLoad))),
  );
  expect(findAverage(highest)).toBeGreaterThan(5);
  const jams = games.map(
    ({ details }) =>
      details.filter((known) =>
        (known as BottleHuntDetails).machines.every(
          ({ kicksLeft }) => kicksLeft > 0,
        ),
      ).length / details.length,
  );
  // Both at once would be a pity, so that hardly ever happens.
  expect(findAverage(jams)).toBeLessThan(0.15);
  expect(findShareOfTurns(games)).toBeGreaterThan(0.15);
});

test.each([2, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(bottleHunt, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(bottleHunt);
});
