import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { pipeBurst } from "../src/server/minigames/pipe-burst.ts";
import { readNetwork } from "../src/shared/minigames/pipe-burst.ts";
import { idle, type Input } from "../src/shared/movement.ts";
import { playWithBots } from "./play-with-bots.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 60_000 });

type Pick = (position: number, isFirstTeam: boolean) => BotStrength;

/** How often the first team wins, or the other one in every second round. */
function measureWins(
  figureCount: number,
  count: number,
  pick: Pick,
  trick?: (own: number) => Input,
): number {
  let wins = 0;
  for (let seed = 0; seed < count; seed++) {
    const isLeft = seed % 2 === 0;
    const half = figureCount / 2;
    const isFirstTeam = (position: number) => position < half === isLeft;
    const strengths = Array.from({ length: figureCount }, (_, position) =>
      pick(position, isFirstTeam(position)),
    );
    // Only one of them tries something else.
    const inputs = trick
      ? { [isLeft ? 0 : half]: trick(isLeft ? -1 : 1) }
      : undefined;
    const { rules } = playWithBots(pipeBurst, seed, strengths, inputs);
    const [winners = []] = rules.rank();
    const isDraw = winners.length === figureCount;
    if (isDraw) wins += 0.5;
    else if (winners.some(isFirstTeam)) wins++;
  }
  return wins / count;
}

test.each([4, 6])("no side is better with %d figures", (figureCount) => {
  const count = 120;
  let leftWins = 0;
  let filled = 0;
  for (let seed = 0; seed < count; seed++) {
    const line = Array.from({ length: figureCount }, () => "AVERAGE" as const);
    const { rules, pawns } = playWithBots(pipeBurst, seed, line);
    if (rules.rank()[0]?.includes(0)) leftWins++;
    filled += Math.max(...readNetwork(pawns).tanks);
  }
  expect(leftWins / count).toBeGreaterThan(0.36);
  expect(leftWins / count).toBeLessThan(0.64);
  // Somebody gets a good part of the water, and nobody is flooded.
  expect(filled / count).toBeGreaterThan(30);
  expect(filled / count).toBeLessThan(90);
});

test("stronger bots win more often, but not always", () => {
  const strong = measureWins(6, 80, (_, isFirst) =>
    isFirst ? "STRONG" : "AVERAGE",
  );
  const average = measureWins(6, 80, (_, isFirst) =>
    isFirst ? "AVERAGE" : "WEAK",
  );
  for (const share of [strong, average]) {
    expect(share).toBeGreaterThan(0.52);
    expect(share).toBeLessThan(0.92);
  }
});

test.each<[string, (own: number) => Input]>([
  ["does nothing", () => idle],
  ["always holds the key to the own side", (own) => ({ ...idle, x: own })],
  [
    "always jumps to the other side",
    (own) => ({ ...idle, x: -own, jump: true }),
  ],
])("nobody wins with a player who %s", (_, trick) => {
  expect(measureWins(4, 60, () => "AVERAGE", trick)).toBeLessThan(0.3);
});
