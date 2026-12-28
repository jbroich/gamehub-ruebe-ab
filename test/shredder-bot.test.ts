import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { shredder } from "../src/server/minigames/shredder.ts";
import {
  hasFallen,
  idle,
  stepsPerSecond,
  type Input,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** A whole game without any player. */
function play(
  seed: number,
  strengths: readonly BotStrength[],
  { firstInput }: { firstInput?: Input } = {},
) {
  const { rules, createBot } = shredder.create({
    figureCount: strengths.length,
    random: createRandom(seed),
  });
  const bots = strengths.map((strength, position) =>
    firstInput && position === 0
      ? () => firstInput
      : createBot({
          position,
          strength,
          random: createRandom(1000 * seed + position),
        }),
  );
  const places = rules.pawns.map(({ x }) => x);
  const restingSteps = strengths.map(() => 0);
  let longestRest = 0;
  let pawns = rules.pawns;
  let step = 0;
  while (!rules.isOver) {
    step++;
    const seen = pawns;
    pawns = rules.step(
      seen,
      bots.map((steer) => steer(seen, step)),
      step,
    );
    pawns.forEach((pawn, position) => {
      const isResting =
        !hasFallen(pawn) && pawn.velocityX === 0 && pawn.velocityZ === 0;
      const steps = isResting ? (restingSteps[position] ?? 0) + 1 : 0;
      restingSteps[position] = steps;
      longestRest = Math.max(longestRest, steps);
    });
  }
  return {
    steps: step,
    seconds: step / stepsPerSecond,
    ranking: rules.rank(),
    longestRest,
    places,
  };
}

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

/** One bot of each strength, over and over. */
const mix = (figureCount: number, seed: number) =>
  range(figureCount).map(
    (position) => strengths[(seed + position) % 3] as BotStrength,
  );

test("hundreds of games end in time, with all numbers of figures", () => {
  const winners = new Set<number | undefined>();
  const lengths: number[] = [];
  for (const seed of range(240)) {
    const figureCount = 2 + (seed % 5);
    const line = mix(figureCount, seed);
    const { seconds, ranking, longestRest } = play(seed, line);
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    // A bot that is stuck reacts, even a slow one.
    expect(longestRest).toBeLessThan(1.5 * stepsPerSecond);
    lengths.push(seconds);
    winners.add(ranking[0]?.[0]);
  }
  expect(Math.max(...lengths)).toBeLessThan(60);
  expect(Math.min(...lengths)).toBeGreaterThan(5);
  const typical = lengths.filter((seconds) => seconds >= 25 && seconds <= 50);
  expect(typical.length / lengths.length).toBeGreaterThan(0.85);
  expect(new Set(lengths).size).toBeGreaterThan(100);
  expect(winners).toEqual(new Set(range(6)));
});

test("up to four figures play as they did before the belt could grow", () => {
  // The steps and who won. A change on purpose has to be balanced again.
  const played = range(9).map((seed) => {
    const { steps, ranking } = play(seed, mix(2 + (seed % 3), seed));
    return [steps, ...ranking.flat()];
  });
  expect(played).toEqual([
    [990, 1, 0],
    [951, 0, 2, 1],
    [1129, 3, 0, 2, 1],
    [1114, 0, 1],
    [1078, 0, 1, 2],
    [872, 3, 1, 0, 2],
    [1037, 1, 0],
    [1176, 0, 1, 2],
    [1055, 3, 0, 1, 2],
  ]);
});

test.each([4, 6])("whoever only jumps is out early (%i)", (figureCount) => {
  const firstInput = { ...idle, z: 1, jump: true };
  const line = Array<BotStrength>(figureCount).fill("WEAK");
  let winCount = 0;
  let placeSum = 0;
  for (const seed of range(60)) {
    const { ranking } = play(seed, line, { firstInput });
    const place = ranking.flat().indexOf(0);
    if (place === 0) winCount++;
    placeSum += place;
  }
  expect(winCount / 60).toBeLessThan(0.05);
  expect(placeSum / 60).toBeGreaterThan(figureCount - 1.6);
});

test.each([
  { figureCount: 4, least: 0.17, most: 0.33 },
  { figureCount: 6, least: 0.11, most: 0.22 },
])("no place at the start decides who wins ($figureCount)", (options) => {
  const { figureCount, least, most } = options;
  const count = 240;
  const winsByFigure = new Map<number, number>();
  const winsByPlace = new Map<number, number>();
  for (const seed of range(count)) {
    const line = Array<BotStrength>(figureCount).fill("AVERAGE");
    const { ranking, places } = play(seed, line);
    const [winners = []] = ranking;
    for (const winner of winners) {
      const place = places[winner] ?? 0;
      const share = 1 / winners.length;
      winsByFigure.set(winner, (winsByFigure.get(winner) ?? 0) + share);
      winsByPlace.set(place, (winsByPlace.get(place) ?? 0) + share);
    }
  }
  for (const wins of [...winsByFigure.values(), ...winsByPlace.values()]) {
    expect(wins / count).toBeGreaterThan(least);
    expect(wins / count).toBeLessThan(most);
  }
  expect(winsByPlace.size).toBe(figureCount);
});

test("a stronger bot wins more often", () => {
  const wins = [0, 0, 0];
  for (const seed of range(90)) {
    // Everybody plays every figure equally often.
    const { ranking } = play(seed, mix(3, seed));
    for (const winner of ranking[0] ?? []) {
      const strength = (seed + winner) % 3;
      wins[strength] = (wins[strength] ?? 0) + 1;
    }
  }
  const [weak = 0, average = 0, strong = 0] = wins;
  expect(weak).toBeGreaterThan(0);
  expect(average).toBeGreaterThan(weak);
  expect(strong).toBeGreaterThan(average);
});
