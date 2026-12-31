import { expect, test } from "vitest";
import { wobblyStack } from "../src/server/minigames/wobbly-stack.ts";
import type { WobblyStackDetails } from "../src/shared/minigames/wobbly-stack.ts";
import { comparePair, playDuel, range, sleep } from "./duel.ts";

test("equal bots win equally often on both sides, after about half a minute", () => {
  const pair = comparePair(wobblyStack, 400, ["AVERAGE", "AVERAGE"]);
  expect(pair.winShare).toBeGreaterThan(0.42);
  expect(pair.winShare).toBeLessThan(0.58);
  expect(pair.drawCount).toBe(0);
  expect(pair.averageSeconds).toBeGreaterThan(25);
  expect(pair.averageSeconds).toBeLessThan(38);
  expect(pair.shortestSeconds).toBeGreaterThan(10);
  expect(pair.longestSeconds).toBeLessThan(65);
});

test("whoever begins has neither an advantage nor a disadvantage", () => {
  const duels = range(400).map((seed) =>
    playDuel(wobblyStack, seed + 200, ["AVERAGE", "AVERAGE"]),
  );
  const isWonByBeginner = duels.filter(({ details, winner }) => {
    const { stacks } = details as WobblyStackDetails;
    return winner === stacks[0]?.beginner;
  });
  const share = isWonByBeginner.length / duels.length;
  expect(share).toBeGreaterThan(0.42);
  expect(share).toBeLessThan(0.6);
  // Whether the number of pulls is odd or even is not decided in advance.
  const counts = duels.map(
    ({ details }) => (details as WobblyStackDetails).pulls.length,
  );
  expect(new Set(counts).size).toBeGreaterThan(2);
});

test("whoever looks further ahead wins more often, but not always", () => {
  const strengths = ["WEAK", "AVERAGE", "STRONG"] as const;
  for (const [index, stronger] of strengths.entries()) {
    const weaker = strengths[index - 1];
    if (!weaker) continue;
    const { winShare } = comparePair(wobblyStack, 300, [stronger, weaker]);
    expect(winShare, `${stronger} against ${weaker}`).toBeGreaterThan(0.56);
    expect(winShare, `${stronger} against ${weaker}`).toBeLessThan(0.88);
  }
});

test("a bot takes its time, like everybody who has to think", () => {
  const { details } = playDuel(wobblyStack, 3, ["STRONG", "STRONG"]);
  const { pulls } = details as WobblyStackDetails;
  for (const [index, { step, isForced }] of pulls.entries()) {
    expect(step - (pulls[index - 1]?.step ?? 0)).toBeGreaterThan(20);
    expect(isForced).toBeUndefined();
  }
});

test("whoever sleeps loses most of the time", () => {
  const { winShare } = comparePair(wobblyStack, 200, [sleep, "AVERAGE"]);
  expect(winShare).toBeLessThan(0.42);
});
