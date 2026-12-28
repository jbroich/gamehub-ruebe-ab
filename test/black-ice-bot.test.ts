import { expect, test, vi } from "vitest";
import { blackIce } from "../src/server/minigames/black-ice.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  blackIce as numbers,
  type BlackIceDetails,
  findPoints,
  IceRink,
} from "../src/shared/minigames/black-ice.ts";
import { stepsPerSecond, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

/** One bot of each strength, over and over. */
const mix = (figureCount: number, seed: number) =>
  range(figureCount).map(
    (position) => strengths[(seed + position) % 3] as BotStrength,
  );

function play(seed: number, line: readonly BotStrength[]) {
  const { rules, createBot } = blackIce.create({
    figureCount: line.length,
    random: createRandom(seed),
  });
  const bots = line.map((strength, position) =>
    createBot({
      position,
      strength,
      random: createRandom(99 * seed + position),
    }),
  );
  let pawns: readonly Pawn[] = rules.pawns;
  let step = 0;
  /** How many blocks lie on the ice, in every step. */
  const blockCounts: number[] = [];
  const watcher = new IceRink(rules.details as BlackIceDetails);
  while (!rules.isOver) {
    step++;
    const seen = pawns;
    pawns = rules.step(
      seen,
      bots.map((steer) => steer(seen, step)),
      step,
    );
    watcher.learn(rules.details as BlackIceDetails);
    const blocks = watcher.blocksAt(step);
    blockCounts.push(blocks.filter(({ y }) => y === 0).length);
  }
  const details = rules.details as BlackIceDetails;
  return {
    seconds: step / stepsPerSecond,
    ranking: rules.rank(),
    places: rules.pawns.map(({ x, z }) => `${x} ${z}`),
    pushes: details.pushes,
    details,
    blockCounts,
  };
}

test("games end in time, and nobody wastes a block", () => {
  for (const seed of range(50)) {
    const figureCount = 2 + (seed % 5);
    const { seconds, ranking, pushes } = play(seed, mix(figureCount, seed));
    expect(seconds).toBeGreaterThan(25);
    expect(seconds).toBeLessThan(42);
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    const { gameCount, turnsPerGame } = numbers;
    expect(pushes).toHaveLength(figureCount * gameCount * turnsPerGame);
  }
});

test.each([4, 6])("the ice never fills up with %i figures", (figureCount) => {
  const counts = range(40).flatMap(
    (seed) => play(seed, mix(figureCount, seed)).blockCounts,
  );
  const average = counts.reduce((sum, count) => sum + count) / counts.length;
  expect(average).toBeLessThan(6);
  const crowded = counts.filter((count) => count > 10);
  expect(crowded.length / counts.length).toBeLessThan(0.13);
});

test("the last push of a game often decides who wins it", () => {
  let changed = 0;
  let games = 0;
  for (const seed of range(60)) {
    const { details } = play(seed, mix(4, seed));
    const rink = new IceRink(details);
    details.counts.forEach((count, game) => {
      const begin = details.turns[game * numbers.turnsPerGame]?.begins ?? 0;
      const last = details.pushes.findLast(
        ({ step }) => step > begin && step <= count,
      );
      const others = details.pushes.filter((push) => push !== last);
      const without = new IceRink({ ...details, pushes: others });
      const findBest = (one: IceRink) => {
        const points = findPoints(one.blocksAt(count), 4);
        return points.indexOf(Math.max(...points));
      };
      games++;
      if (findBest(rink) !== findBest(without)) changed++;
    });
  }
  expect(changed / games).toBeGreaterThan(0.25);
});

test("no place around the ice decides who wins", () => {
  const count = 160;
  const wins = new Map<string, number>();
  for (const seed of range(count)) {
    const { ranking, places } = play(seed, Array(4).fill("AVERAGE") as never);
    const place = places[ranking[0]?.[0] ?? 0] ?? "";
    wins.set(place, (wins.get(place) ?? 0) + 1);
  }
  expect(wins.size).toBe(4);
  for (const share of wins.values()) {
    expect(share / count).toBeGreaterThan(0.14);
    expect(share / count).toBeLessThan(0.37);
  }
});

test("a stronger bot wins more often", () => {
  const winsOf = (strength: BotStrength) =>
    range(80).filter((seed) => {
      const line: BotStrength[] = [strength, "AVERAGE", "AVERAGE", "AVERAGE"];
      return play(seed, line).ranking[0]?.includes(0);
    }).length;
  expect(winsOf("STRONG")).toBeGreaterThan(winsOf("WEAK") + 5);
});
