import type { Autopilot } from "../src/server/room.ts";
import type {
  BotStrength,
  Minigame,
} from "../src/server/minigames/minigame.ts";
import { idle, type Pawn, stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Does nothing at all, like somebody who has gone to the kitchen. */
export const sleep: Autopilot = () => idle;

export const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

/** Plays a whole duel without any player, from the start signal to its end. */
export function playDuel(
  minigame: Minigame,
  seed: number,
  fighters: readonly [BotStrength | Autopilot, BotStrength | Autopilot],
) {
  const { rules, createBot } = minigame.create({
    figureCount: 2,
    random: createRandom(seed),
  });
  const steerers = fighters.map((fighter, position) =>
    typeof fighter === "function"
      ? fighter
      : createBot({
          position,
          strength: fighter,
          // Far apart, because neighboring seeds begin alike.
          random: createRandom(seed * 7919 + position * 104_729),
        }),
  );
  const states: (readonly Pawn[])[] = [rules.pawns];
  let step = 0;
  while (!rules.isOver) {
    if (step > 60 * stepsPerSecond) throw new Error("This never ends");
    step++;
    const pawns = states.at(-1) ?? [];
    const inputs = steerers.map((steer) => steer(pawns, step));
    states.push(rules.step(pawns, inputs, step));
  }
  const [winners = []] = rules.rank();
  return {
    seconds: step / stepsPerSecond,
    states,
    details: rules.details,
    /** Undefined for a draw. */
    winner: winners.length === 1 ? winners[0] : undefined,
  };
}

/** How a few hundred duels between the same two go. */
export function comparePair(
  minigame: Minigame,
  count: number,
  fighters: Parameters<typeof playDuel>[2],
) {
  const duels = range(count).map((seed) =>
    playDuel(minigame, seed + 1, fighters),
  );
  const seconds = duels.map((duel) => duel.seconds);
  const countWinner = (winner: number | undefined) =>
    duels.filter((duel) => duel.winner === winner).length;
  return {
    /** Of the first one, who always stands on the left. */
    winShare: countWinner(0) / count,
    drawCount: countWinner(undefined),
    averageSeconds: seconds.reduce((sum, one) => sum + one, 0) / count,
    shortestSeconds: Math.min(...seconds),
    longestSeconds: Math.max(...seconds),
  };
}
