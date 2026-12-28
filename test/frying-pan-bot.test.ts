import { expect, test } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { fryingPan } from "../src/server/minigames/frying-pan.ts";
import {
  hasFallen,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findAverage,
  playCrowd,
} from "./crowd.ts";
import { range } from "./duel.ts";

test.each([4, 6])("nobody has to watch for long (%i figures)", (count) => {
  const line = Array<BotStrength>(count).fill("AVERAGE");
  const games = range(30).map((seed) => playCrowd(fryingPan, seed + 1, line));
  const seconds = games.map(({ states }) => states.length / stepsPerSecond);
  expect(findAverage(seconds)).toBeGreaterThan(18);
  expect(findAverage(seconds)).toBeLessThan(35);
  const waits = games
    .map(({ states }) => states.length - states.findIndex(hasLostSomebody))
    .toSorted((one, other) => one - other)
    .map((steps) => steps / stepsPerSecond);
  expect(findAverage(waits)).toBeLessThan(11);
  // Nine out of ten times, it is over soon.
  expect(waits[26]).toBeLessThan(16);
  for (const { leaders } of games) expect(leaders.at(-1)).toHaveLength(1);
});

test("whoever never shoves anybody still gets their share", () => {
  const rounds = 160;
  let wins = 0;
  for (const seed of range(rounds)) {
    const peaceful = seed % 4;
    const { rules, createBot } = fryingPan.create({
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
  // Four fifths of a quarter.
  expect(wins / rounds).toBeGreaterThan(0.2);
});

test.each([2, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(fryingPan, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(fryingPan);
});

function hasLostSomebody(pawns: readonly Pawn[]): boolean {
  return pawns.some(hasFallen);
}
