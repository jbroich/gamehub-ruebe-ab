import { expect, test } from "vitest";
import { guardDog } from "../src/server/minigames/guard-dog.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  guardDog as numbers,
  Yard,
} from "../src/shared/minigames/guard-dog.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import { idle, type Input, stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { playWithBots, type PlayedRound } from "./play-with-bots.ts";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

function play(
  seed: number,
  figureCount: number,
  dogs: BotStrength,
  thieves: BotStrength,
  inputs: Record<number, Input> = {},
): PlayedRound {
  const dogCount = countSmallerTeam(figureCount);
  const strengths = range(figureCount).map((position) =>
    position < dogCount ? dogs : thieves,
  );
  return playWithBots(guardDog, seed, strengths, inputs);
}

const hasDogWon = ({ rules }: PlayedRound) =>
  rules.rank()[0]?.includes(0) ?? false;

function shareOf(
  count: number,
  figureCount: number,
  dogs: BotStrength,
  thieves: BotStrength,
): number {
  const rounds = range(count).map((seed) =>
    play(seed, figureCount, dogs, thieves),
  );
  return rounds.filter(hasDogWon).length / count;
}

test.each([4, 6])("both sides win about equally often (%i)", (figureCount) => {
  const share = shareOf(200, figureCount, "AVERAGE", "AVERAGE");
  expect(share).toBeGreaterThan(0.4);
  expect(share).toBeLessThan(0.6);
});

test.each([4, 6])("rounds are long enough, and end in time (%i)", (count) => {
  const rounds = range(50).map((seed) =>
    play(seed, count, "AVERAGE", "AVERAGE"),
  );
  for (const { rules, seconds } of rounds) {
    expect(rules.isOver).toBe(true);
    expect(rules.rank().flat().toSorted()).toEqual(range(count));
    expect(seconds).toBeLessThanOrEqual(numbers.seconds);
    expect(seconds).toBeGreaterThan(10);
  }
  const long = rounds.filter(({ seconds }) => seconds > 20);
  expect(long.length / rounds.length).toBeGreaterThan(0.75);
});

test.each([4, 6])("ten seconds before the end, all is open (%i)", (count) => {
  const outcomes: boolean[] = [];
  const strengths = range(count).map((): BotStrength => "AVERAGE");
  for (const seed of range(80)) {
    const { rules, createBot } = guardDog.create({
      figureCount: count,
      random: createRandom(seed),
    });
    const bots = strengths.map((strength, position) =>
      createBot({ position, strength, random: createRandom(seed + position) }),
    );
    let { pawns } = rules;
    let step = 0;
    while (!rules.isOver) {
      step++;
      const seen = pawns;
      const wishes = bots.map((steer) => steer(seen, step));
      pawns = rules.step(seen, wishes, step);
      if (rules.isOver && step > (numbers.seconds - 10) * stepsPerSecond) {
        outcomes.push(rules.rank()[0]?.includes(0) ?? false);
      }
    }
  }
  // Most rounds get that far, and from there, both sides still win some.
  expect(outcomes.length).toBeGreaterThan(40);
  const share = outcomes.filter(Boolean).length / outcomes.length;
  expect(share).toBeGreaterThan(0.3);
  expect(share).toBeLessThan(0.8);
});

test("it matters on both sides who is better", () => {
  const strongDog = shareOf(60, 4, "STRONG", "WEAK");
  const strongThieves = shareOf(60, 4, "WEAK", "STRONG");
  expect(strongDog).toBeGreaterThan(strongThieves + 0.15);
});

test("a dog that sleeps does not win, and neither do lazy thieves", () => {
  for (const seed of range(8)) {
    const asleep = play(seed, 4, "WEAK", "WEAK", { 0: idle });
    expect(hasDogWon(asleep)).toBe(false);
    const alone = play(seed, 4, "AVERAGE", "AVERAGE", { 1: idle, 2: idle });
    expect(hasDogWon(alone)).toBe(true);
  }
});

test("dogs that think ahead rarely run into the end of their chain", () => {
  const countYanks = (strength: BotStrength) => {
    let yanks = 0;
    for (const seed of range(12)) {
      const { rules, createBot } = guardDog.create({
        figureCount: 4,
        random: createRandom(seed),
      });
      const bots = range(4).map((position) =>
        createBot({
          position,
          strength,
          random: createRandom(seed + position),
        }),
      );
      let { pawns } = rules;
      for (let step = 1; !rules.isOver; step++) {
        const seen = pawns;
        pawns = rules.step(
          seen,
          bots.map((steer) => steer(seen, step)),
          step,
        );
        if (pawns[0]?.staggerSteps === numbers.yankSteps) yanks++;
      }
    }
    return yanks;
  };
  expect(countYanks("STRONG")).toBeLessThan(countYanks("WEAK") / 2);
});

test("only knows the numbers of figures that a session has", () => {
  expect(guardDog.figureCounts).toEqual([4, 6]);
  for (const figureCount of guardDog.figureCounts) {
    expect(new Yard(figureCount).plan.trees.length).toBeGreaterThan(1);
  }
});
