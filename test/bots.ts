import type {
  BotStrength,
  Minigame,
} from "../src/server/minigames/minigame.ts";
import {
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

export const strengths = [
  "WEAK",
  "AVERAGE",
  "STRONG",
] as const satisfies readonly BotStrength[];

export const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

/** One bot of each strength, over and over. */
export const mixStrengths = (figureCount: number, seed: number) =>
  range(figureCount).map(
    (position) => strengths[(seed + position) % 3] as BotStrength,
  );

interface Options {
  readonly game: Minigame;
  readonly seed: number;
  /** One bot for each of them. */
  readonly strengths: readonly BotStrength[];
  /** Somebody who takes the place of the first bot. */
  readonly first?: (step: number) => Input;
  /** Is called after every step, with the pawns before and after it. */
  readonly watch?: (after: readonly Pawn[], before: readonly Pawn[]) => void;
}

/** Plays a whole round with bots only. */
export function playRound({ game, seed, strengths, first, watch }: Options) {
  const { rules, createBot } = game.create({
    figureCount: strengths.length,
    random: createRandom(seed),
  });
  const bots = strengths.map((strength, position) =>
    first && position === 0
      ? (_: readonly Pawn[], step: number) => first(step)
      : createBot({
          position,
          strength,
          random: createRandom(1000 * seed + position),
        }),
  );
  let { pawns } = rules;
  let step = 0;
  while (!rules.isOver) {
    step++;
    const before = pawns;
    const inputs = bots.map((steer) => steer(before, step));
    pawns = rules.step(before, inputs, step);
    watch?.(pawns, before);
  }
  return {
    seconds: step / stepsPerSecond,
    ranking: rules.rank(),
    start: rules.pawns,
  };
}

/** How often each position wins. Whoever shares a victory only gets a part. */
export function countWins(
  rounds: readonly { ranking: readonly (readonly number[])[] }[],
  figureCount: number,
): number[] {
  const wins = range(figureCount).map(() => 0);
  for (const { ranking } of rounds) {
    const [best = []] = ranking;
    for (const position of best) {
      wins[position] = (wins[position] ?? 0) + 1 / best.length;
    }
  }
  return wins.map((count) => count / rounds.length);
}
