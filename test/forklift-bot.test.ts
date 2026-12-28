import { expect, test, vi } from "vitest";
import { forklift } from "../src/server/minigames/forklift.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { forklift as rules } from "../src/shared/minigames/forklift.ts";
import { stepsPerSecond } from "../src/shared/movement.ts";
import { countWins, playRound, range } from "./bots.ts";

vi.setConfig({ testTimeout: 30_000 });

test.each([4, 6])("both sides win equally often (%i)", (figureCount) => {
  const line = range(figureCount).map((): BotStrength => "AVERAGE");
  const rounds = range(120).map((seed) =>
    playRound({ game: forklift, seed, strengths: line }),
  );
  const [first = 0] = countWins(
    rounds.map(({ ranking }) => ({
      ranking: ranking.map((group) =>
        // Half of a draw belongs to each side.
        group.length === figureCount ? group : group.slice(0, 1),
      ),
    })),
    figureCount,
  );
  const draws = rounds.filter(({ ranking }) => ranking.length === 1).length;
  expect(first).toBeGreaterThan(0.33);
  expect(first).toBeLessThan(0.6);
  expect(draws / rounds.length).toBeLessThan(0.12);
  const longest = (rules.duration + rules.overtime) / stepsPerSecond;
  for (const { seconds } of rounds) {
    expect(seconds).toBeGreaterThanOrEqual(rules.duration / stepsPerSecond);
    expect(seconds).toBeLessThanOrEqual(longest);
  }
});

test.each([4, 6])("the stronger team wins more often (%i)", (figureCount) => {
  let wins = 0;
  let losses = 0;
  for (const seed of range(80)) {
    const strong = seed % 2;
    const teamOf = (position: number) => (position < figureCount / 2 ? 0 : 1);
    const line = range(figureCount).map((position): BotStrength =>
      teamOf(position) === strong ? "STRONG" : "WEAK",
    );
    const { ranking } = playRound({ game: forklift, seed, strengths: line });
    if (ranking.length === 1) continue;
    if (teamOf(ranking[0]?.[0] ?? 0) === strong) wins++;
    else losses++;
  }
  expect(wins).toBeGreaterThan(losses);
  // In a quick fight over the last crate, everybody has a chance.
  if (figureCount === 4) expect(losses).toBeGreaterThan(8);
});
