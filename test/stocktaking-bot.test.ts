import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { stocktaking } from "../src/server/minigames/stocktaking.ts";
import { stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

/** A whole game without any player. */
function play(seed: number, line: readonly BotStrength[]) {
  const { rules, createBot } = stocktaking.create({
    figureCount: line.length,
    random: createRandom(seed),
  });
  const bots = line.map((strength, position) =>
    createBot({
      position,
      strength,
      random: createRandom(1000 * seed + position),
    }),
  );
  const places = rules.pawns.map(({ x }) => x);
  let pawns = rules.pawns;
  let step = 0;
  while (!rules.isOver) {
    step++;
    const seen = pawns;
    const inputs = bots.map((steer) => steer(seen, step));
    pawns = rules.step(seen, inputs, step);
  }
  return { seconds: step / stepsPerSecond, ranking: rules.rank(), places };
}

const mix = (figureCount: number, seed: number) =>
  range(figureCount).map(
    (position) => strengths[(seed + position) % 3] as BotStrength,
  );

test("games with all numbers of figures have a clear winner", () => {
  let tieCount = 0;
  for (const seed of range(100)) {
    const figureCount = 2 + (seed % 5);
    const { seconds, ranking } = play(seed, mix(figureCount, seed));
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    expect(seconds).toBeGreaterThan(30);
    expect(seconds).toBeLessThan(41);
    if (ranking[0]?.length !== 1) tieCount++;
  }
  expect(tieCount).toBeLessThan(4);
});

test.each([
  { figureCount: 4, least: 0.15, most: 0.36 },
  { figureCount: 6, least: 0.08, most: 0.27 },
])("no place at the start decides who wins ($figureCount)", (options) => {
  const { figureCount, least, most } = options;
  const count = 180;
  const winsByPlace = new Map<number, number>();
  const winsByPosition = new Map<number, number>();
  for (const seed of range(count)) {
    const line = Array<BotStrength>(figureCount).fill("AVERAGE");
    const { ranking, places } = play(seed, line);
    const [winners = []] = ranking;
    for (const winner of winners) {
      const place = places[winner] ?? 0;
      const share = 1 / winners.length;
      winsByPlace.set(place, (winsByPlace.get(place) ?? 0) + share);
      winsByPosition.set(winner, (winsByPosition.get(winner) ?? 0) + share);
    }
  }
  for (const wins of [winsByPlace, winsByPosition]) {
    expect(wins.size).toBe(figureCount);
    for (const share of wins.values()) {
      expect(share / count).toBeGreaterThan(least);
      expect(share / count).toBeLessThan(most);
    }
  }
});

test("a stronger bot wins more often", () => {
  const wins = [0, 0, 0];
  for (const seed of range(120)) {
    // Everybody plays every figure equally often.
    const { ranking } = play(seed, mix(3, seed));
    for (const winner of ranking[0] ?? []) {
      const strength = (seed + winner) % 3;
      wins[strength] = (wins[strength] ?? 0) + 1;
    }
  }
  const [weak = 0, average = 0, strong = 0] = wins;
  expect(weak).toBeGreaterThan(5);
  expect(average).toBeGreaterThan(weak);
  expect(strong).toBeGreaterThan(average);
});
