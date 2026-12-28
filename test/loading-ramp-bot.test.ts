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
import { createRandom } from "../src/shared/random.ts";

test("something happens all the time, and it stays open until the end", () => {
  const games = playCrowds(loadingRamp, 24);
  const shoveCounts = games.map(({ details }) => {
    const losses = details.map(
      (known) => (known as LoadingRampDetails).lastLoss,
    );
    return new Set(losses.filter((loss) => loss?.by !== undefined)).size;
  });
  expect(findAverage(shoveCounts)).toBeGreaterThan(5);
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

test("whoever keeps out of the way and never shoves gets their share", () => {
  const rounds = 120;
  let wins = 0;
  for (const seed of range(rounds)) {
    const peaceful = seed % 4;
    const { rules, createBot } = loadingRamp.create({
      figureCount: 4,
      random: createRandom(seed + 1),
    });
    const bots = range(4).map((position) =>
      createBot({
        position,
        strength: "AVERAGE",
        random: createRandom(seed * 7919 + position * 104_729),
      }),
    );
    let { pawns } = rules;
    for (let step = 1; !rules.isOver; step++) {
      const inputs = bots.map((steer, position) => {
        const input = steer(pawns, step);
        return position === peaceful ? { ...input, shove: false } : input;
      });
      pawns = rules.step(pawns, inputs, step);
    }
    if (rules.rank()[0]?.includes(peaceful)) wins++;
  }
  // Four fifths of a quarter, minus a bit of luck.
  expect(wins / rounds).toBeGreaterThan(0.17);
});
