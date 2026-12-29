import { expect, test } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { safeCracker } from "../src/server/minigames/safe-cracker.ts";
import { createSafeCrackerBot } from "../src/server/minigames/safe-cracker-bot.ts";
import {
  createCrackers,
  turnDials,
} from "../src/shared/minigames/safe-cracker.ts";
import { stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Whole games take a while on a busy computer. */
const range = (count: number) => Array.from({ length: count }, (_, i) => i);

/** A whole duel without any player. */
function play(seed: number, line: readonly [BotStrength, BotStrength]) {
  const { rules, createBot } = safeCracker.create({
    figureCount: 2,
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

test("a duel takes about half a minute, and no side is better", () => {
  const count = 400;
  const lengths: number[] = [];
  let leftWins = 0;
  for (const seed of range(count)) {
    const { seconds, ranking } = play(seed, ["AVERAGE", "AVERAGE"]);
    expect(ranking.flat().toSorted()).toEqual([0, 1]);
    lengths.push(seconds);
    const [winners = []] = ranking;
    if (winners.includes(0)) leftWins += 1 / winners.length;
  }
  lengths.sort((one, other) => one - other);
  const median = lengths[count / 2] ?? 0;
  expect(lengths[0]).toBeGreaterThan(14);
  expect(median).toBeGreaterThan(25);
  expect(median).toBeLessThan(33);
  expect(lengths[Math.floor(count * 0.95)]).toBeLessThan(42);
  expect(lengths.at(-1)).toBeLessThan(52);
  expect(leftWins / count).toBeGreaterThan(0.4);
  expect(leftWins / count).toBeLessThan(0.6);
});

test.each([
  ["STRONG", "AVERAGE"],
  ["AVERAGE", "WEAK"],
] as const)("%s wins more often than %s", (better, worse) => {
  let wins = 0;
  for (const seed of range(200)) {
    const isLeft = seed % 2 === 0;
    const { ranking } = play(seed, isLeft ? [better, worse] : [worse, better]);
    if (ranking[0]?.[0] === (isLeft ? 0 : 1)) wins++;
  }
  expect(wins / 200).toBeGreaterThan(0.52);
  expect(wins / 200).toBeLessThan(0.9);
});

test("a bot does not react before the needle trembles", () => {
  // It already knows the place, like every page, but it does not look yet.
  const catchesAt = 1000;
  const steer = createSafeCrackerBot(
    () => ({
      details: {
        opened: [{ count: 0, at: 0 }],
        catches: [catchesAt, null] as const,
        wins: [],
      },
      privateDetails: { position: 0 },
    }),
    { position: 0, strength: "STRONG", random: createRandom(2) },
  );
  let pawns = createCrackers();
  const presses = range(60).map((step) => {
    const input = steer(pawns, step);
    pawns = turnDials(pawns, [input], step);
    return input.x;
  });
  // Keeps on searching in one direction.
  expect(new Set(presses).size).toBe(1);
});
