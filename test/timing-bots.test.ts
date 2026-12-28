import { describe, expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { peeler as peelerGame } from "../src/server/minigames/peeler.ts";
import { riggedScales } from "../src/server/minigames/rigged-scales.ts";
import { peeler, type PeelerDetails } from "../src/shared/minigames/peeler.ts";
import type { RiggedScalesDetails } from "../src/shared/minigames/rigged-scales.ts";
import type { MinigameRules } from "../src/shared/minigames/rules.ts";
import { idle, stepsPerSecond } from "../src/shared/movement.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";

vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);
const strengths: readonly BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

/** Far apart, because neighboring seeds begin alike. */
const seedOf = (round: number) => (round + 1) * 104_729;

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

describe.each([riggedScales, peelerGame])("$id", (minigame) => {
  test("takes about half a minute with every number of bots", () => {
    for (const figureCount of [2, 3, 4, 5, 6]) {
      const rounds = range(30).map((seed) =>
        playWithBots(
          minigame,
          seedOf(seed),
          Array<BotStrength>(figureCount).fill("AVERAGE"),
        ),
      );
      const seconds = rounds.map((round) => round.seconds);
      expect(average(seconds)).toBeGreaterThan(26);
      expect(average(seconds)).toBeLessThan(37);
      expect(Math.max(...seconds)).toBeLessThan(48);
      for (const { rules } of rounds) {
        expect(rules.rank().flat().toSorted()).toEqual(range(figureCount));
      }
    }
  });

  test("favors the stronger bot, and no place", () => {
    const count = 300;
    const winsByStrength = [0, 0, 0];
    const winsByPlace = [0, 0, 0];
    for (const seed of range(count)) {
      const line = range(3).map((at) => strengths[(seed + at) % 3] ?? "WEAK");
      const [winners = []] = playWithBots(
        minigame,
        seedOf(seed),
        line,
      ).rules.rank();
      for (const winner of winners) {
        const strength = (seed + winner) % 3;
        const share = 1 / winners.length;
        winsByStrength[strength] = (winsByStrength[strength] ?? 0) + share;
        winsByPlace[winner] = (winsByPlace[winner] ?? 0) + share;
      }
    }
    const [weak = 0, medium = 0, strong = 0] = winsByStrength;
    expect(weak).toBeGreaterThan(0);
    expect(medium).toBeGreaterThan(weak);
    expect(strong).toBeGreaterThan(medium);
    for (const wins of winsByPlace) {
      expect(wins / count).toBeGreaterThan(0.24);
      expect(wins / count).toBeLessThan(0.43);
    }
  });

  test("is not won by whoever does nothing", () => {
    for (const seed of range(10)) {
      const bots: BotStrength[] = ["WEAK", "WEAK"];
      const inputs = { 0: idle };
      const { rules } = playWithBots(minigame, seedOf(seed), bots, inputs);
      expect(rules.rank()[0]).not.toContain(0);
    }
  });
});

describe("tricks that would make Schälmaschine boring", () => {
  const readDetails = (rules: MinigameRules) => rules.details as PeelerDetails;

  /** Against three average bots, so that a quarter is fair. */
  function measureWins(trick: Trick): number {
    const count = 200;
    const bots = Array<BotStrength>(4).fill("AVERAGE");
    let wins = 0;
    for (const seed of range(count)) {
      const own = seed % 4;
      const { rules } = playWithBots(peelerGame, seedOf(seed), bots, {
        [own]: trick,
      });
      const [winners = []] = rules.rank();
      if (winners.includes(own)) wins += 1 / winners.length;
    }
    return wins / count;
  }

  test.each([1.5, 3, 4.5])("always pulling after %d s", (seconds) => {
    const trick: Trick = (rules) => (_, step) => {
      const { from = 0 } = readDetails(rules).rounds.at(-1) ?? {};
      const start = from + peeler.loading;
      return { ...idle, jump: step > start + seconds * stepsPerSecond };
    };
    expect(measureWins(trick)).toBeLessThan(0.3);
  });

  test("reacting to every strike, but never to a feint", () => {
    const reaction = 9;
    const trick: Trick = (rules) => (_, step) => {
      const latest = readDetails(rules).moves.at(-1);
      const isStriking = latest?.speed === -peeler.strikeSpeed;
      return { ...idle, jump: isStriking && step >= latest.step + reaction };
    };
    const wins = measureWins(trick);
    expect(wins).toBeGreaterThan(0.12);
    expect(wins).toBeLessThan(0.4);
  });
});

test("bots miss the weight like people, but rarely tip over", () => {
  const misses: number[] = [];
  let collapsed = 0;
  for (const seed of range(60)) {
    const { rules } = playWithBots(riggedScales, seedOf(seed), strengths);
    const { rounds, results } = rules.details as RiggedScalesDetails;
    results.forEach(({ weights }, number) => {
      for (const weight of weights) {
        if (weight === undefined) collapsed++;
        else misses.push(Math.abs(weight - (rounds[number]?.target ?? 0)));
      }
    });
  }
  expect(average(misses)).toBeGreaterThan(40);
  expect(average(misses)).toBeLessThan(180);
  expect(collapsed / misses.length).toBeLessThan(0.05);
});

test("bots lose some skin, and nobody gets away with sleeping", () => {
  let peeled = 0;
  let hands = 0;
  for (const seed of range(60)) {
    const { rules } = playWithBots(peelerGame, seedOf(seed), strengths);
    for (const result of (rules.details as PeelerDetails).results) {
      hands += result.gains.length;
      peeled += result.peeled.length;
    }
  }
  expect(peeled / hands).toBeGreaterThan(0.05);
  expect(peeled / hands).toBeLessThan(0.3);
  const sleeper = { 0: idle };
  const { rules } = playWithBots(peelerGame, 1, strengths, sleeper);
  expect(rules.rank().at(-1)).toEqual([0]);
});
