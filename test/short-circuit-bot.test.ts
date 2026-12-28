import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { shortCircuit } from "../src/server/minigames/short-circuit.ts";
import { stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

/** A whole game without any player. */
function play(seed: number, line: readonly BotStrength[]) {
  const { rules, createBot } = shortCircuit.create({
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
  const places = rules.pawns.map(({ z }) => z);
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

test("hundreds of games end in time, with all numbers of figures", () => {
  const lengths = new Map<number, number[]>();
  for (const seed of range(250)) {
    const figureCount = 2 + (seed % 5);
    const { seconds, ranking } = play(seed, mix(figureCount, seed));
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    expect(seconds).toBeLessThan(50);
    const known = lengths.get(figureCount) ?? [];
    lengths.set(figureCount, [...known, seconds]);
  }
  for (const [figureCount, seconds] of lengths) {
    const median = seconds.toSorted((a, b) => a - b)[seconds.length >> 1] ?? 0;
    // With two, the first mistake is the last one.
    expect(median).toBeGreaterThan(figureCount > 3 ? 18 : 8);
    expect(median).toBeLessThan(40);
  }
});

test.each([
  { figureCount: 4, least: 0.15, most: 0.35 },
  { figureCount: 6, least: 0.08, most: 0.26 },
])("no place at the start decides who wins ($figureCount)", (options) => {
  const { figureCount, least, most } = options;
  const count = 240;
  const wins = new Map<number, number>();
  for (const seed of range(count)) {
    const line = Array<BotStrength>(figureCount).fill("AVERAGE");
    const { ranking, places } = play(seed, line);
    const [winners = []] = ranking;
    for (const winner of winners) {
      const place = places[winner] ?? 0;
      wins.set(place, (wins.get(place) ?? 0) + 1 / winners.length);
    }
  }
  expect(wins.size).toBe(figureCount);
  for (const share of wins.values()) {
    expect(share / count).toBeGreaterThan(least);
    expect(share / count).toBeLessThan(most);
  }
});

test("a stronger bot wins more often", () => {
  const wins = [0, 0, 0];
  for (const seed of range(150)) {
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

test("a bot that takes over in the middle of a round goes on", () => {
  const { rules, createBot } = shortCircuit.create({
    figureCount: 2,
    random: createRandom(5),
  });
  const options = { strength: "STRONG", random: createRandom(1) } as const;
  const early = createBot({ ...options, position: 0 });
  let late: ReturnType<typeof createBot> | undefined;
  let pawns = rules.pawns;
  for (let step = 1; step < 170 && !rules.isOver; step++) {
    // The plates are dark again, so it has not seen anything.
    if (step === 100) late = createBot({ ...options, position: 1 });
    const seen = pawns;
    const input = late?.(seen, step);
    pawns = rules.step(
      seen,
      [early(seen, step), ...(input ? [input] : [])],
      step,
    );
  }
  expect(pawns[1]?.x).toBeGreaterThan(rules.pawns[1]?.x ?? 0);
});
