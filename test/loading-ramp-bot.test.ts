import { expect, test } from "vitest";
import { loadingRamp } from "../src/server/minigames/loading-ramp.ts";
import type { LoadingRampDetails } from "../src/shared/minigames/loading-ramp.ts";
import {
  hasFallen,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findAverage,
  findShareOfTurns,
  playCrowds,
} from "./crowd.ts";
import { range } from "./duel.ts";

test("something happens all the time, and it stays open until the end", () => {
  const games = playCrowds(loadingRamp, 24);
  const shoveCounts = games.map(({ details }) => {
    const losses = details.map(
      (known) => (known as LoadingRampDetails).lastLoss,
    );
    return new Set(losses.filter((loss) => loss?.by !== undefined)).size;
  });
  expect(findAverage(shoveCounts)).toBeGreaterThan(8);
  for (const { states } of games) {
    for (const position of range(4)) {
      let absence = 0;
      for (const pawns of states) {
        const isAway = hasFallen(pawns[position] as Pawn);
        absence = isAway ? absence + 1 : 0;
        expect(absence).toBeLessThan(2 * stepsPerSecond);
      }
    }
  }
  expect(findShareOfTurns(games)).toBeGreaterThan(0.15);
});

test.each([2, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(loadingRamp, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(loadingRamp, 90);
});
