import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { smugglerBoat } from "../src/server/minigames/smuggler-boat.ts";
import { smugglerBoat as rules } from "../src/shared/minigames/smuggler-boat.ts";
import { idle, stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { playRound, range } from "./bots.ts";

vi.setConfig({ testTimeout: 30_000 });

const teamOf = (position: number, figureCount: number) =>
  position < figureCount / 2 ? 0 : 1;

test.each([4, 6])("both boats win equally often (%i)", (figureCount) => {
  const line = range(figureCount).map((): BotStrength => "AVERAGE");
  const lengths: number[] = [];
  let firstWins = 0;
  let backWins = 0;
  let turnedLate = 0;
  const count = 150;
  for (const seed of range(count)) {
    /** Which team was ahead after every step. */
    const leaders: number[] = [];
    const { ranking, seconds, start } = playRound({
      game: smugglerBoat,
      seed,
      strengths: line,
      watch: (pawns) => {
        const first = Math.max(...pawns.map(({ x }) => x));
        const leader = pawns.findIndex(({ x }) => x === first);
        leaders.push(teamOf(leader, figureCount));
      },
    });
    lengths.push(seconds);
    const winner = ranking[0]?.[0] ?? 0;
    if (teamOf(winner, figureCount) === 0) firstWins++;
    if ((start[winner]?.z ?? 0) < 0) backWins++;
    const arrival = leaders.length - rules.runOut;
    const late = leaders[arrival - 10 * stepsPerSecond];
    if (late !== teamOf(winner, figureCount)) turnedLate++;
  }
  for (const wins of [firstWins, backWins]) {
    expect(wins / count).toBeGreaterThan(0.36);
    expect(wins / count).toBeLessThan(0.64);
  }
  // Ten seconds before the end, it still is worth trying.
  expect(turnedLate / count).toBeGreaterThan(0.25);
  const usual = lengths.toSorted((one, other) => one - other)[count >> 1] ?? 0;
  expect(usual).toBeGreaterThan(27);
  expect(usual).toBeLessThan(38);
  expect(Math.max(...lengths)).toBeLessThan(rules.longest / stepsPerSecond);
});

test.each([4, 6])("the stronger crew wins more often (%i)", (figureCount) => {
  let wins = 0;
  const count = 60;
  for (const seed of range(count)) {
    const strong = seed % 2;
    const line = range(figureCount).map((position): BotStrength =>
      teamOf(position, figureCount) === strong ? "STRONG" : "WEAK",
    );
    const { ranking } = playRound({
      game: smugglerBoat,
      seed,
      strengths: line,
    });
    if (teamOf(ranking[0]?.[0] ?? 0, figureCount) === strong) wins++;
  }
  expect(wins / count).toBeGreaterThan(0.6);
});

test("whoever only keeps the rhythm and never looks has no advantage", () => {
  let wins = 0;
  const count = 80;
  for (const seed of range(count)) {
    const random = createRandom(seed);
    const { rules, createBot } = smugglerBoat.create({
      figureCount: 4,
      random,
    });
    const bots = range(4).map((position) =>
      createBot({ position, strength: "AVERAGE", random }),
    );
    const blind = seed % 2;
    const isPulling = [false, false, false, false];
    let { pawns } = rules;
    for (let step = 1; !rules.isOver; step++) {
      const seen = pawns;
      const inputs = bots.map((steer, position) => {
        if (teamOf(position, 4) !== blind) return steer(seen, step);
        // Even two people who count aloud are not exactly together.
        const isDue = step % 31 < 17;
        if (random() < 0.4) isPulling[position] = isDue;
        return { ...idle, jump: isPulling[position] ?? false };
      });
      pawns = rules.step(seen, inputs, step);
    }
    if (teamOf(rules.rank()[0]?.[0] ?? 0, 4) === blind) wins++;
  }
  expect(wins / count).toBeLessThan(0.65);
});
