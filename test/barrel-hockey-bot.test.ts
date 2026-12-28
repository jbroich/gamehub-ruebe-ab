import { expect, test } from "vitest";
import { barrelHockey } from "../src/server/minigames/barrel-hockey.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  barrelHockey as numbers,
  Rink,
} from "../src/shared/minigames/barrel-hockey.ts";
import type { BarrelHockeyDetails } from "../src/shared/minigames/barrel-hockey.ts";
import { idle, type Input } from "../src/shared/movement.ts";
import { playWithBots, type PlayedRound } from "./play-with-bots.ts";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

function play(
  seed: number,
  figureCount: number,
  left: BotStrength = "AVERAGE",
  right: BotStrength = "AVERAGE",
  inputs: Record<number, Input> = {},
): PlayedRound {
  const strengths = range(figureCount).map((position) =>
    position < figureCount / 2 ? left : right,
  );
  return playWithBots(barrelHockey, seed, strengths, inputs);
}

/** 1 if the left team wins, and a half for a draw. */
function scoreOf({ rules }: PlayedRound): number {
  const [best = [], ...others] = rules.rank();
  if (others.length === 0) return 0.5;
  return best.includes(0) ? 1 : 0;
}

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

test.each([4, 6])("both sides have the same chances (%i)", (figureCount) => {
  const rounds = range(120).map((seed) => play(seed, figureCount));
  const score = average(rounds.map(scoreOf));
  expect(score).toBeGreaterThan(0.38);
  expect(score).toBeLessThan(0.62);
  const draws = rounds.filter((round) => scoreOf(round) === 0.5);
  expect(draws.length / rounds.length).toBeLessThan(0.15);
});

test.each([4, 6])("there is always something to cheer (%i)", (figureCount) => {
  const rounds = range(50).map((seed) => play(seed, figureCount));
  const longest = numbers.seconds + numbers.overtimeSeconds;
  const goals = rounds.map(({ rules, seconds }) => {
    expect(rules.isOver).toBe(true);
    expect(rules.rank().flat().toSorted()).toEqual(range(figureCount));
    expect(seconds).toBeLessThanOrEqual(longest);
    return (rules.details as BarrelHockeyDetails).goals.length;
  });
  expect(average(goals)).toBeGreaterThan(2);
  expect(average(goals)).toBeLessThan(8);
});

test("ten seconds before the end, the leader is not safe", () => {
  let changed = 0;
  const count = 80;
  for (const seed of range(count)) {
    const { details } = play(seed, 4).rules as { details: BarrelHockeyDetails };
    const until = (step: number) => {
      const goals = details.goals.filter((goal) => goal.step <= step);
      const rink = new Rink({ ...details, goals });
      return Math.sign(rink.countGoals(0) - rink.countGoals(1));
    };
    if (until((numbers.seconds - 10) * 30) !== until(Infinity)) changed++;
  }
  expect(changed / count).toBeGreaterThan(0.25);
});

test("it matters who is better, on both sides", () => {
  const seeds = range(30);
  const strong = seeds.map((seed) => scoreOf(play(seed, 4, "STRONG", "WEAK")));
  const weak = seeds.map((seed) => scoreOf(play(seed, 4, "WEAK", "STRONG")));
  expect(average(strong)).toBeGreaterThan(0.75);
  expect(average(weak)).toBeLessThan(0.25);
});

test("nobody wins by standing around or by always running ahead", () => {
  const ahead: Input = { ...idle, x: 1, shove: true };
  for (const lazy of [idle, ahead]) {
    const scores = range(12).map((seed) =>
      scoreOf(play(seed, 4, "WEAK", "AVERAGE", { 0: lazy, 1: lazy })),
    );
    expect(average(scores)).toBeLessThan(0.1);
  }
});
