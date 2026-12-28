import { expect, test } from "vitest";
import { cleaver } from "../src/server/minigames/cleaver.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { cleaver as numbers } from "../src/shared/minigames/cleaver.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import { idle, type Input } from "../src/shared/movement.ts";
import { playWithBots, type PlayedRound } from "./play-with-bots.ts";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

function play(
  seed: number,
  figureCount: number,
  leaders: BotStrength,
  runners: BotStrength,
  inputs: Record<number, Input> = {},
): PlayedRound {
  const leaderCount = countSmallerTeam(figureCount);
  const strengths = range(figureCount).map((position) =>
    position < leaderCount ? leaders : runners,
  );
  return playWithBots(cleaver, seed, strengths, inputs);
}

const hasLeaderWon = ({ rules }: PlayedRound) =>
  rules.rank()[0]?.includes(0) ?? false;

function shareOf(rounds: readonly PlayedRound[]): number {
  return rounds.filter(hasLeaderWon).length / rounds.length;
}

// It is balanced for a person among them, see `cleaver-person.test.ts`.
test.each([4, 6])("neither side of bots always wins (%i)", (figureCount) => {
  const rounds = range(200).map((seed) =>
    play(seed, figureCount, "AVERAGE", "AVERAGE"),
  );
  expect(shareOf(rounds)).toBeGreaterThan(0.38);
  expect(shareOf(rounds)).toBeLessThan(0.76);
  for (const { rules, seconds } of rounds) {
    expect(rules.isOver).toBe(true);
    expect(rules.rank().flat().toSorted()).toEqual(range(figureCount));
    expect(seconds).toBeLessThanOrEqual(numbers.seconds);
  }
  // Ten seconds before the end, hardly anything is decided.
  const open = rounds.filter(({ seconds }) => seconds > numbers.seconds - 10);
  expect(open.length / rounds.length).toBeGreaterThan(0.85);
});

test("it matters on both sides who is better", () => {
  const seeds = range(40);
  const strongLeader = seeds.map((seed) => play(seed, 4, "STRONG", "WEAK"));
  const strongRunners = seeds.map((seed) => play(seed, 4, "WEAK", "STRONG"));
  expect(shareOf(strongLeader)).toBeGreaterThan(0.7);
  expect(shareOf(strongRunners)).toBeLessThan(0.35);
});

test("holding a key is not enough on either side", () => {
  const seeds = range(20);
  const strike: Input = { ...idle, jump: true };
  const lazyLeader = seeds.map((seed) =>
    play(seed, 4, "AVERAGE", "AVERAGE", { 0: strike }),
  );
  expect(shareOf(lazyLeader)).toBeLessThan(0.35);
  const hopping: Input = { ...idle, x: 1, jump: true };
  const lazyRunners = seeds.map((seed) =>
    play(seed, 4, "WEAK", "AVERAGE", { 1: hopping, 2: hopping, 3: idle }),
  );
  expect(shareOf(lazyRunners)).toBe(1);
});
