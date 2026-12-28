import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { pipeBurst } from "../src/server/minigames/pipe-burst.ts";
import {
  countWater,
  type PipeBurstDetails,
} from "../src/shared/minigames/pipe-burst.ts";
import { idle, type Input } from "../src/shared/movement.ts";
import { playWithBots } from "./play-with-bots.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 60_000 });

/**
 * How often one side wins. In every second round, it is the other side.
 * @param trick What one of them presses all the time instead of being a bot.
 */
function measureWins(
  figureCount: number,
  count: number,
  [own, other]: readonly [BotStrength, BotStrength],
  trick?: (side: number) => Input,
): number {
  let wins = 0;
  const half = figureCount / 2;
  for (let seed = 1; seed <= count; seed++) {
    const isLeft = seed % 2 === 0;
    const isOwn = (position: number) => position < half === isLeft;
    const strengths = Array.from({ length: figureCount }, (_, position) =>
      isOwn(position) ? own : other,
    );
    const inputs = trick ? { [isLeft ? 0 : half]: trick(isLeft ? 1 : -1) } : {};
    const { rules } = playWithBots(pipeBurst, seed, strengths, inputs);
    if (rules.rank()[0]?.some(isOwn)) wins++;
  }
  return wins / count;
}

test.each([4, 6])("fair, and never boring with %d figures", (figureCount) => {
  const count = 100;
  const line = Array.from({ length: figureCount }, () => "AVERAGE" as const);
  let leftWins = 0;
  let turnedCount = 0;
  const lengths: number[] = [];
  for (let seed = 1; seed <= count; seed++) {
    const { rules, seconds, steps } = playWithBots(pipeBurst, seed, line);
    const details = rules.details as PipeBurstDetails;
    const isLeft = rules.rank()[0]?.includes(0) ?? false;
    if (isLeft) leftWins++;
    // Ten seconds before the last load.
    const then = steps - 48 - 300;
    const lead = countWater(details, 1, then) - countWater(details, -1, then);
    if (lead === 0) turnedCount += 0.5;
    else if (lead > 0 !== isLeft) turnedCount++;
    lengths.push(seconds);
  }
  lengths.sort((one, other) => one - other);
  expect(leftWins / count).toBeGreaterThan(0.36);
  expect(leftWins / count).toBeLessThan(0.64);
  expect(lengths[count / 2]).toBeGreaterThan(22);
  expect(lengths[count / 2]).toBeLessThan(38);
  expect(lengths.at(-1)).toBeLessThan(55);
  expect(turnedCount / count).toBeGreaterThan(0.2);
});

test("stronger bots win more often, but not always", () => {
  for (const pair of [
    ["STRONG", "AVERAGE"],
    ["AVERAGE", "WEAK"],
  ] as const) {
    const share = measureWins(4, 80, pair);
    expect(share).toBeGreaterThan(0.55);
    expect(share).toBeLessThan(0.95);
  }
});

test.each<[string, (side: number) => Input, number]>([
  ["does nothing", () => idle, 0.15],
  ["always holds the key", (side) => ({ ...idle, x: side }), 0.45],
  ["always jumps", (side) => ({ ...idle, x: side, jump: true }), 0.45],
])("nobody gets far with a player who %s", (_, trick, most) => {
  const share = measureWins(4, 60, ["AVERAGE", "AVERAGE"], trick);
  expect(share).toBeLessThan(most);
});
