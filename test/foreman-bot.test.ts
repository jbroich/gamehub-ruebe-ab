import { expect, test, vi } from "vitest";
import { foreman } from "../src/server/minigames/foreman.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { rules as boardRules } from "../src/shared/board.ts";
import { foreman as rules } from "../src/shared/minigames/foreman.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import { hasFallen, idle, type Input } from "../src/shared/movement.ts";
import { playWithBots, type PlayedRound } from "./play-with-bots.ts";

/** Whole shifts take a while on a busy computer. */
vi.setConfig({ testTimeout: 40_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

function play(
  seed: number,
  figureCount: number,
  leaders: BotStrength,
  crew: BotStrength,
  inputs: Record<number, Input> = {},
): PlayedRound {
  const leaderCount = countSmallerTeam(figureCount);
  const strengths = range(figureCount).map((position) =>
    position < leaderCount ? leaders : crew,
  );
  return playWithBots(foreman, seed, strengths, inputs);
}

const hasLeaderWon = ({ rules }: PlayedRound) =>
  rules.rank()[0]?.includes(0) ?? false;

/** How often the cabins win. */
function shareOf(
  count: number,
  figureCount: number,
  leaders: BotStrength,
  crew: BotStrength,
): number {
  const rounds = range(count).map((seed) =>
    play(seed, figureCount, leaders, crew),
  );
  return rounds.filter(hasLeaderWon).length / count;
}

test.each([4, 6])("both sides win about equally often (%i)", (figureCount) => {
  const share = shareOf(300, figureCount, "AVERAGE", "AVERAGE");
  expect(share).toBeGreaterThan(0.42);
  expect(share).toBeLessThan(0.58);
  // So nobody earns more because of the side they were put on.
  const { winner, loser } = boardRules.teamPayouts;
  const earnings = (wins: number) => wins * winner + (1 - wins) * loser;
  const difference = earnings(share) - earnings(1 - share);
  expect(Math.abs(difference)).toBeLessThan(1);
});

test.each([4, 6])("shifts are close, and end in time (%i)", (figureCount) => {
  const rounds = range(60).map((seed) =>
    play(seed, figureCount, "AVERAGE", "AVERAGE"),
  );
  const left: number[] = [];
  for (const { rules: played, pawns, seconds } of rounds) {
    expect(played.isOver).toBe(true);
    expect(played.rank().flat().toSorted()).toEqual(range(figureCount));
    expect(seconds).toBeLessThanOrEqual(rules.shiftSeconds);
    expect(seconds).toBeGreaterThan(8);
    left.push(pawns.filter(({ x, y }) => x < 5 && y >= 0).length);
  }
  const long = rounds.filter(({ seconds }) => seconds > 24);
  expect(long.length / rounds.length).toBeGreaterThan(0.8);
  // A crew that is still complete in the end had nothing to be afraid of.
  const crewCount = figureCount - countSmallerTeam(figureCount);
  const complete = left.filter((count) => count === crewCount);
  expect(complete.length / rounds.length).toBeLessThan(0.15);
});

test("it matters on both sides who is better", () => {
  const strongLeader = shareOf(60, 4, "STRONG", "WEAK");
  const equal = shareOf(60, 4, "AVERAGE", "AVERAGE");
  const strongCrew = shareOf(60, 4, "WEAK", "STRONG");
  expect(strongLeader).toBeGreaterThan(equal);
  expect(equal).toBeGreaterThan(strongCrew);
});

test("a cabin that does nothing never wins", () => {
  for (const seed of range(20)) {
    const round = play(seed, 4, "WEAK", "WEAK", { 0: idle });
    expect(hasLeaderWon(round)).toBe(false);
    expect(round.pawns.some(hasFallen)).toBe(false);
  }
});

test("holding one key is not enough on either side", () => {
  let leaderWins = 0;
  let survivals = 0;
  const count = 40;
  for (const seed of range(count)) {
    const lazy = { ...idle, jump: true };
    if (hasLeaderWon(play(seed, 4, "WEAK", "AVERAGE", { 0: lazy }))) {
      leaderWins++;
    }
    const hopping = { ...idle, x: 1, jump: true };
    const { pawns } = play(seed, 4, "AVERAGE", "AVERAGE", { 1: hopping });
    if (pawns[1] && !hasFallen(pawns[1])) survivals++;
  }
  expect(leaderWins / count).toBeLessThan(0.1);
  expect(survivals / count).toBeLessThan(0.2);
});
