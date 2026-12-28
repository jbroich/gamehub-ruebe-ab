import type {
  BotStrength,
  Minigame,
} from "../src/server/minigames/minigame.ts";
import type { MinigameRules } from "../src/shared/minigames/rules.ts";
import {
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

export interface PlayedRound {
  readonly rules: MinigameRules;
  /** Where everybody was in the end. */
  readonly pawns: readonly Pawn[];
  readonly steps: number;
  readonly seconds: number;
}

/** No game may last longer, see `longestGameSteps`. */
const longestRound = 60 * stepsPerSecond;

/**
 * Plays a whole round of a minigame without any player.
 * @param inputs Replaces the bots at these positions.
 */
export function playWithBots(
  game: Minigame,
  seed: number,
  strengths: readonly BotStrength[],
  inputs: Readonly<Record<number, Input>> = {},
): PlayedRound {
  const { rules, createBot } = game.create({
    figureCount: strengths.length,
    random: createRandom(seed),
  });
  const bots = strengths.map((strength, position) => {
    const input = inputs[position];
    if (input) return () => input;
    const random = createRandom(1000 * seed + position);
    return createBot({ position, strength, random });
  });
  let { pawns } = rules;
  let steps = 0;
  while (!rules.isOver && steps < longestRound) {
    steps++;
    const seen = pawns;
    const wishes = bots.map((steer) => steer(seen, steps));
    pawns = rules.step(seen, wishes, steps);
  }
  return { rules, pawns, steps, seconds: steps / stepsPerSecond };
}
