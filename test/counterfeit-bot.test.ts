import { expect, test, vi } from "vitest";
import { counterfeit } from "../src/server/minigames/counterfeit.ts";
import { createCounterfeitBot } from "../src/server/minigames/counterfeit-bot.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { type Note } from "../src/shared/minigames/counterfeit.ts";
import { stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

/** A whole game without any player. */
function play(seed: number, line: readonly BotStrength[]) {
  const { rules, createBot } = counterfeit.create({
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
  let pawns = rules.pawns;
  let step = 0;
  while (!rules.isOver) {
    step++;
    const seen = pawns;
    const inputs = bots.map((steer) => steer(seen, step));
    pawns = rules.step(seen, inputs, step);
  }
  return { seconds: step / stepsPerSecond, ranking: rules.rank() };
}

const mix = (figureCount: number, seed: number) =>
  range(figureCount).map(
    (position) => strengths[(seed + position) % 3] as BotStrength,
  );

test("hundreds of games end in time, with all numbers of figures", () => {
  const lengths: number[] = [];
  for (const seed of range(250)) {
    const figureCount = 2 + (seed % 5);
    const { seconds, ranking } = play(seed, mix(figureCount, seed));
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    lengths.push(seconds);
  }
  expect(Math.min(...lengths)).toBeGreaterThan(16);
  expect(Math.max(...lengths)).toBeLessThan(49);
  const typical = lengths.filter((seconds) => seconds >= 21 && seconds <= 36);
  expect(typical.length / lengths.length).toBeGreaterThan(0.9);
});

test.each([4, 6])("no seat decides who wins (%i)", (figureCount) => {
  const count = 240;
  const wins = range(figureCount).map(() => 0);
  for (const seed of range(count)) {
    const line = Array<BotStrength>(figureCount).fill("AVERAGE");
    const [winners = []] = play(seed, line).ranking;
    for (const winner of winners) {
      wins[winner] = (wins[winner] ?? 0) + 1 / winners.length;
    }
  }
  for (const share of wins) {
    expect((share / count) * figureCount).toBeGreaterThan(0.6);
    expect((share / count) * figureCount).toBeLessThan(1.45);
  }
});

test("a stronger bot wins more often", () => {
  const wins = [0, 0, 0];
  for (const seed of range(150)) {
    // Everybody plays every figure equally often.
    for (const winner of play(seed, mix(3, seed)).ranking[0] ?? []) {
      const strength = (seed + winner) % 3;
      wins[strength] = (wins[strength] ?? 0) + 1;
    }
  }
  const [weak = 0, average = 0, strong = 0] = wins;
  expect(weak).toBeGreaterThan(5);
  expect(average).toBeGreaterThan(weak);
  expect(strong).toBeGreaterThan(average);
});

test("a bot only throws what lies in front of it", () => {
  let note: Note | undefined;
  const details = { places: [0, 1], counts: [0, 0], sortings: [] };
  const steer = createCounterfeitBot(
    () => ({ details, privateDetails: { position: 0, ...(note && { note }) } }),
    { position: 0, strength: "STRONG", random: createRandom(1) },
  );
  const throwsBetween = (from: number, to: number) =>
    range(to - from).filter((passed) => steer([], from + passed).x !== 0);
  expect(throwsBetween(1, 100)).toEqual([]);
  note = { number: 0, shownAt: 150, wear: 0 };
  expect(throwsBetween(100, 150)).toEqual([]);
  expect(throwsBetween(150, 250)).toHaveLength(1);
});
