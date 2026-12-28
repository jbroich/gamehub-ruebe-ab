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

test("towers grow, everybody earns something, and it stays open", () => {
  const games = playCrowds(bottleHunt, 24);
  const highest = games.map(({ states }) =>
    Math.max(...states.flatMap((pawns) => pawns.map(findLoad))),
  );
  expect(findAverage(highest)).toBeGreaterThan(5);
  const money = games.map(({ details }) =>
    (details.at(-1) as BottleHuntDetails).points.toSorted(
      (one, other) => one - other,
    ),
  );
  const [poorest, richest] = [0, 3].map((place) =>
    findAverage(money.map((points) => points[place] ?? 0)),
  );
  expect(poorest).toBeGreaterThan(0.5 * (richest ?? 0));
  expect(findShareOfTurns(games)).toBeGreaterThan(0.15);
});

test.each([2, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(bottleHunt, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(bottleHunt);
});
