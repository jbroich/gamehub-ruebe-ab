import { expect } from "vitest";
import type {
  BotStrength,
  Minigame,
} from "../src/server/minigames/minigame.ts";
import type { MinigameRules } from "../src/shared/minigames/rules.ts";
import { type Pawn, stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./duel.ts";

const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

export interface CrowdedGame {
  readonly rules: MinigameRules;
  /** Everybody in every step, beginning with the start signal. */
  readonly states: readonly (readonly Pawn[])[];
  /** Who was ahead after every step. */
  readonly leaders: readonly (readonly number[])[];
  /** Whatever the pages got to know, in every step. */
  readonly details: readonly unknown[];
}

/** Plays a whole game for everybody without any player, and remembers it. */
export function playCrowd(
  game: Minigame,
  seed: number,
  line: readonly BotStrength[],
): CrowdedGame {
  const { rules, createBot } = game.create({
    figureCount: line.length,
    random: createRandom(seed),
  });
  const bots = line.map((strength, position) =>
    createBot({
      position,
      strength,
      // Far apart, because neighboring seeds begin alike.
      random: createRandom(seed * 7919 + position * 104_729),
    }),
  );
  const states: (readonly Pawn[])[] = [rules.pawns];
  const leaders: (readonly number[])[] = [rules.rank()[0] ?? []];
  const details: unknown[] = [rules.details];
  while (!rules.isOver) {
    const pawns = states.at(-1) ?? [];
    const step = states.length;
    const inputs = bots.map((steer) => steer(pawns, step));
    states.push(rules.step(pawns, inputs, step));
    leaders.push(rules.rank()[0] ?? []);
    details.push(rules.details);
  }
  return { rules, states, leaders, details };
}

/** Some games between four equal ones. */
export function playCrowds(game: Minigame, count: number): CrowdedGame[] {
  const line = Array<BotStrength>(4).fill("AVERAGE");
  return range(count).map((seed) => playCrowd(game, seed + 1, line));
}

export function findAverage(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** In how many games somebody else wins than who led ten seconds before. */
export function findShareOfTurns(games: readonly CrowdedGame[]): number {
  const turned = games.filter(({ leaders }) => {
    const before = leaders.at(-10 * stepsPerSecond) ?? [];
    return !leaders.at(-1)?.some((winner) => before.includes(winner));
  });
  return turned.length / games.length;
}

/** Nobody may win or lose because of where they stand at the start. */
export function expectFairPlaces(game: Minigame, figureCount: number): void {
  const rounds = 60;
  const wins = range(figureCount).map(() => 0);
  const line = Array<BotStrength>(figureCount).fill("AVERAGE");
  for (const seed of range(rounds)) {
    const winners = playCrowd(game, seed + 1, line).leaders.at(-1) ?? [];
    for (const winner of winners) {
      wins[winner] = (wins[winner] ?? 0) + 1 / winners.length;
    }
  }
  for (const won of wins) {
    expect(won / rounds).toBeGreaterThan(0.25 / figureCount);
    expect(won / rounds).toBeLessThan(2.2 / figureCount);
  }
}

export function expectStrengthToCount(game: Minigame, rounds = 45): void {
  const wins = [0, 0, 0];
  for (const seed of range(rounds)) {
    // Everybody plays every figure equally often.
    const line = range(3).map((at) => strengths[(seed + at) % 3]);
    const { leaders } = playCrowd(game, seed + 1, line as BotStrength[]);
    for (const winner of leaders.at(-1) ?? []) {
      const strength = (seed + winner) % 3;
      wins[strength] = (wins[strength] ?? 0) + 1;
    }
  }
  const [weak = 0, average = 0, strong = 0] = wins;
  expect(average).toBeGreaterThan(weak);
  expect(strong).toBeGreaterThan(average);
}
