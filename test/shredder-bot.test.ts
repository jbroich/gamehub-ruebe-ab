import { expect, test } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { shredder } from "../src/server/minigames/shredder.ts";
import { hasFallen, stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** A whole game without any player. */
function play(seed: number, strengths: readonly BotStrength[]) {
  const { rules, createBot } = shredder.create({
    figureCount: strengths.length,
    random: createRandom(seed),
  });
  const bots = strengths.map((strength, position) =>
    createBot({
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
    seconds: step / stepsPerSecond,
    ranking: rules.rank(),
    longestRest,
    places,
  };
}

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

test("hundreds of games end in time, with all numbers of figures", () => {
  const winners = new Set<number | undefined>();
  const lengths: number[] = [];
  for (const seed of range(240)) {
    const figureCount = 2 + (seed % 3);
    const line = range(figureCount).map(
      (position) => strengths[(seed + position) % 3] as BotStrength,
    );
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
  expect(winners).toEqual(new Set([0, 1, 2, 3]));
});

test("no figure and no place at the start decides who wins", () => {
  const count = 240;
  const winsByFigure = new Map<number, number>();
  const winsByPlace = new Map<number, number>();
  for (const seed of range(count)) {
    const { ranking, places } = play(seed, Array(4).fill("AVERAGE"));
    const [winners = []] = ranking;
    for (const winner of winners) {
      const place = places[winner] ?? 0;
      const share = 1 / winners.length;
      winsByFigure.set(winner, (winsByFigure.get(winner) ?? 0) + share);
      winsByPlace.set(place, (winsByPlace.get(place) ?? 0) + share);
    }
  }
  for (const wins of [...winsByFigure.values(), ...winsByPlace.values()]) {
    expect(wins / count).toBeGreaterThan(0.17);
    expect(wins / count).toBeLessThan(0.33);
  }
  expect(winsByPlace.size).toBe(4);
});

test("a stronger bot wins more often", () => {
  const wins = [0, 0, 0];
  for (const seed of range(90)) {
    // Everybody plays every figure equally often.
    const line = range(3).map((i) => strengths[(seed + i) % 3] as BotStrength);
    const { ranking } = play(seed, line);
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
