import { expect, test, vi } from "vitest";
import { getaway } from "../src/server/minigames/getaway.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { getaway as rules, wayOf } from "../src/shared/minigames/getaway.ts";
import { stepsPerSecond } from "../src/shared/movement.ts";
import { playRound, range } from "./bots.ts";

vi.setConfig({ testTimeout: 30_000 });

const teamOf = (position: number, figureCount: number) =>
  position < figureCount / 2 ? 0 : 1;

test.each([4, 6])("both vans win equally often (%i)", (figureCount) => {
  const line = range(figureCount).map((): BotStrength => "AVERAGE");
  let firstWins = 0;
  let turnedLate = 0;
  const count = 120;
  for (const seed of range(count)) {
    /** Which team was ahead after every step. */
    const leaders: number[] = [];
    const { ranking, seconds } = playRound({
      game: getaway,
      seed,
      strengths: line,
      watch: (pawns) => {
        const first = Math.max(...pawns.map(wayOf));
        const leader = pawns.findIndex((pawn) => wayOf(pawn) === first);
        leaders.push(teamOf(leader, figureCount));
      },
    });
    expect(seconds).toBeGreaterThan(33);
    expect(seconds).toBeLessThan(43);
    const winner = teamOf(ranking[0]?.[0] ?? 0, figureCount);
    if (winner === 0) firstWins++;
    const arrival = leaders.length - rules.runOut;
    if (leaders[arrival - 10 * stepsPerSecond] !== winner) turnedLate++;
  }
  expect(firstWins / count).toBeGreaterThan(0.36);
  expect(firstWins / count).toBeLessThan(0.64);
  // Ten seconds before the end, it still is worth trying.
  expect(turnedLate / count).toBeGreaterThan(0.1);
});

test("the stronger crew wins more often", () => {
  let wins = 0;
  const count = 120;
  for (const seed of range(count)) {
    const strong = seed % 2;
    const line = range(4).map((position): BotStrength =>
      teamOf(position, 4) === strong ? "STRONG" : "WEAK",
    );
    const { ranking } = playRound({ game: getaway, seed, strengths: line });
    if (teamOf(ranking[0]?.[0] ?? 0, 4) === strong) wins++;
  }
  expect(wins / count).toBeGreaterThan(0.53);
});
