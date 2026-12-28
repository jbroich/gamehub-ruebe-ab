import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { smugglerBoat } from "../src/server/minigames/smuggler-boat.ts";
import {
  beats,
  findBeat,
  smugglerBoat as rules,
} from "../src/shared/minigames/smuggler-boat.ts";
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
  let turnedLate = 0;
  const count = 150;
  for (const seed of range(count)) {
    /** Which team was ahead after every step. */
    const leaders: number[] = [];
    const { ranking, seconds } = playRound({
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
    const arrival = leaders.length - rules.runOut;
    const late = leaders[arrival - 10 * stepsPerSecond];
    if (late !== teamOf(winner, figureCount)) turnedLate++;
  }
  expect(firstWins / count).toBeGreaterThan(0.36);
  expect(firstWins / count).toBeLessThan(0.64);
  // Ten seconds before the end, it still is worth trying.
  expect(turnedLate / count).toBeGreaterThan(0.25);
  const usual = lengths.toSorted((one, other) => one - other)[count >> 1] ?? 0;
  expect(usual).toBeGreaterThan(27);
  expect(usual).toBeLessThan(41);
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

/** Plays one side against average bots, and returns how often it wins. */
function countWins(
  figureCount: number,
  /** Whether a position of the crew plays like this, or like a bot. */
  play: (
    seat: number,
    step: number,
    random: () => number,
  ) => boolean | undefined,
): number {
  const count = 80;
  let wins = 0;
  for (const seed of range(count)) {
    const random = createRandom(seed);
    const { rules, createBot } = smugglerBoat.create({ figureCount, random });
    const bots = range(figureCount).map((position) =>
      createBot({ position, strength: "AVERAGE", random }),
    );
    const side = seed % 2;
    let { pawns } = rules;
    for (let step = 1; !rules.isOver; step++) {
      const seen = pawns;
      const inputs = bots.map((steer, position) => {
        const own = steer(seen, step);
        if (teamOf(position, figureCount) !== side) return own;
        const jump = play(position % (figureCount / 2), step, random);
        return jump === undefined ? own : { ...idle, jump };
      });
      pawns = rules.step(seen, inputs, step);
    }
    const winner = rules.rank()[0]?.[0] ?? 0;
    if (teamOf(winner, figureCount) === side) wins++;
  }
  return wins / count;
}

test.each([4, 6])("somebody who listens can win with a bot (%i)", (count) => {
  // Most of the time a bit late, and never exactly the same.
  let late = 0;
  let beat = -1;
  const wins = countWins(count, (seat, step, random) => {
    if (seat > 0) return undefined;
    const next = findBeat(step + 5);
    if (next !== beat) {
      beat = next;
      late = Math.round(1 + (random() + random() + random() - 1.5) * 4.5);
    }
    const pressed = (beats[beat] ?? 0) + late;
    return step >= pressed && step < pressed + 4;
  });
  expect(wins).toBeGreaterThan(0.5);
});

test("whoever does not listen never wins", () => {
  expect(countWins(4, (_, step) => step % 4 < 2)).toBeLessThan(0.1);
  expect(countWins(4, (_, step) => step % 33 < 5)).toBeLessThan(0.2);
});
