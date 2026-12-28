import { expect, test, vi } from "vitest";
import { wobblyStack } from "../src/server/minigames/wobbly-stack.ts";
import type { WobblyStackDetails } from "../src/shared/minigames/wobbly-stack.ts";
import { comparePair, playDuel, range, sleep } from "./duel.ts";

/** Whole duels take a while on a busy computer. */
vi.setConfig({ testTimeout: 60_000 });

test("equal bots win equally often on both sides, after about a quarter of a minute", () => {
  const pair = comparePair(wobblyStack, 100, ["AVERAGE", "AVERAGE"]);
  expect(pair.winShare).toBeGreaterThan(0.36);
  expect(pair.winShare).toBeLessThan(0.64);
  expect(pair.drawCount).toBeLessThan(4);
  expect(pair.averageSeconds).toBeGreaterThan(12);
  expect(pair.averageSeconds).toBeLessThan(22);
  expect(pair.shortestSeconds).toBeGreaterThan(2);
  expect(pair.longestSeconds).toBeLessThan(60);
});

test("whoever begins has neither an advantage nor a disadvantage", () => {
  const duels = range(110).map((seed) =>
    playDuel(wobblyStack, seed + 200, ["AVERAGE", "AVERAGE"]),
  );
  const isWonByBeginner = duels.filter(({ details, winner }) => {
    const { beginner } = details as WobblyStackDetails;
    return winner === beginner;
  });
  const share = isWonByBeginner.length / duels.length;
  expect(share).toBeGreaterThan(0.36);
  expect(share).toBeLessThan(0.67);
  // Whether the number of pulls is odd or even is not decided in advance.
  const counts = duels.map(
    ({ details }) => (details as WobblyStackDetails).pulls.length,
  );
  expect(new Set(counts).size).toBeGreaterThan(2);
});

test("a stronger bot wins more often, but not always", () => {
  const { winShare } = comparePair(wobblyStack, 70, ["STRONG", "WEAK"]);
  expect(winShare).toBeGreaterThan(0.55);
  expect(winShare).toBeLessThan(0.95);
});

test("whoever sleeps loses most of the time", () => {
  const { winShare } = comparePair(wobblyStack, 50, [sleep, "AVERAGE"]);
  expect(winShare).toBeLessThan(0.35);
});
