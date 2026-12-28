import { describe, expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { nightWatchman } from "../src/server/minigames/night-watchman.ts";
import { WayFinder } from "../src/server/minigames/way-finder.ts";
import {
  type NightWatchmanDetails,
  nightWatchman as rulesOfGame,
} from "../src/shared/minigames/night-watchman.ts";
import { idle, type Input } from "../src/shared/movement.ts";
import { playWithBots } from "./play-with-bots.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

/** A whole round without any player. */
function play(
  seed: number,
  strengths: readonly BotStrength[],
  inputs?: Readonly<Record<number, Input>>,
) {
  // Far apart, because neighboring seeds begin alike.
  const { rules, seconds } = playWithBots(
    nightWatchman,
    seed * 104_729,
    strengths,
    inputs,
  );
  const { lanes, thieves } = rules.details as NightWatchmanDetails;
  return { seconds, ranking: rules.rank(), lanes, thieves };
}

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

test("bots of every number carry something out, and get caught sometimes", () => {
  for (const figureCount of [2, 3, 4, 5, 6]) {
    const rounds = range(14).map((seed) =>
      play(seed + 1, Array<BotStrength>(figureCount).fill("AVERAGE")),
    );
    const thieves = rounds.flatMap((round) => round.thieves);
    expect(average(thieves.map(({ bags }) => bags))).toBeGreaterThan(0.6);
    const catches = average(thieves.map((thief) => thief.catches));
    expect(catches).toBeGreaterThan(0.5);
    expect(catches).toBeLessThan(2.5);
    for (const { seconds, ranking } of rounds) {
      expect(seconds).toBe(40);
      expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    }
  }
});

test("a stronger bot wins more often, and no lane decides who wins", () => {
  const count = 120;
  const winsByStrength = [0, 0, 0];
  const winsByLane = [0, 0, 0];
  for (const seed of range(count)) {
    const line = range(3).map((at) => strengths[(seed + at) % 3] ?? "WEAK");
    const { ranking, lanes } = play(seed + 1, line);
    const [winners = []] = ranking;
    for (const winner of winners) {
      const strength = (seed + winner) % 3;
      const lane = lanes[winner] ?? 0;
      const share = 1 / winners.length;
      winsByStrength[strength] = (winsByStrength[strength] ?? 0) + share;
      winsByLane[lane] = (winsByLane[lane] ?? 0) + share;
    }
  }
  const [weak = 0, medium = 0, strong = 0] = winsByStrength;
  expect(weak).toBeGreaterThan(0);
  expect(medium).toBeGreaterThan(weak);
  expect(strong).toBeGreaterThan(medium);
  for (const wins of winsByLane) {
    expect(wins / count).toBeGreaterThan(0.18);
    expect(wins / count).toBeLessThan(0.5);
  }
});

test("nobody wins by standing around", () => {
  for (const seed of range(12)) {
    const { ranking } = play(seed + 1, ["WEAK", "WEAK", "WEAK"], {
      0: idle,
    });
    expect(ranking[0]).not.toContain(0);
  }
});

describe("the way finder", () => {
  const crate = { x: 0, z: 0, halfWidth: 0.6, halfDepth: 0.6, height: 1 };
  const wayFinder = new WayFinder(rulesOfGame, [crate]);

  test("leads around an obstacle and knows how far that is", () => {
    const goal = { x: 3, z: 0 };
    let place = { x: -3, z: 0 };
    let length = 0;
    for (let step = 0; step < 500; step++) {
      const way = wayFinder.directionTo(goal, place);
      if (!way) break;
      place = { x: place.x + way.x * 0.02, z: place.z + way.z * 0.02 };
      length += 0.02;
      const [aside, before] = [place.x, place.z].map((at) =>
        Math.max(0, Math.abs(at) - 0.6),
      ) as [number, number];
      expect(Math.hypot(aside, before)).toBeGreaterThan(0.3);
    }
    expect(Math.hypot(place.x - goal.x, place.z - goal.z)).toBeLessThan(0.5);
    expect(length).toBeGreaterThan(6);
    const distance = wayFinder.distanceTo(goal, { x: -3, z: 0 });
    expect(Math.abs(distance - length)).toBeLessThan(0.8);
  });

  test("also helps whoever stands where nobody should be", () => {
    const way = wayFinder.directionTo({ x: 3, z: 0 }, { x: 0.9, z: 0.2 });
    expect(way?.x).toBeGreaterThan(0);
  });
});
