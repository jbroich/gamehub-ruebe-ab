import type { Rubbish } from "../../../src/shared/minigames/backyard.ts";
import {
  ratBody,
  readRat,
  type Yard,
} from "../../../src/shared/minigames/rat-race.ts";
import { idle, type Pawn } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

export const ratRace: Example = {
  referenceStep: 453,
  seed: 8,
  figureCount: 4,
  own: 1,
  // The rules draw nothing but the seed of the yard, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  /** Everybody takes the closest free lane, except for one who dreams a lot. */
  steer(rules) {
    const { yard } = rules as typeof rules & { yard: Yard };
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        const { lane } = readRat(pawn);
        const ahead = findRow(yard, pawns, pawn, step);
        const isDreaming = position === 2 && (ahead[0]?.id ?? 0) % 2 === 0;
        if (isDreaming) return idle;
        const thing = ahead.find((one) => one.lane === lane);
        const lanes = Array.from(
          { length: yard.laneCount },
          (_, index) => index,
        );
        const priceOf = (goal: number) => {
          const kind = ahead.find((one) => one.lane === goal)?.kind;
          const price = kind === "BIN" ? 20 : kind ? 1.5 : 0;
          // Everybody likes another part of the yard.
          const taste = 0.4 * Math.abs(goal - position);
          return Math.abs(goal - lane) + price + taste;
        };
        const goal = lanes.reduce((best, one) =>
          priceOf(one) < priceOf(best) ? one : best,
        );
        const gap = thing
          ? thing.x - thing.halfWidth - pawn.x - ratBody.chest
          : Infinity;
        return {
          ...idle,
          z: step % 8 < 4 ? Math.sign(goal - lane) : 0,
          jump: thing?.kind !== "BIN" && gap < 1.4,
          shove: position === 1 && step % 90 === 80,
        };
      });
  },
};

/** Everything that lies next to each other in front of somebody. */
function findRow(
  yard: Yard,
  pawns: readonly Pawn[],
  { x }: Pawn,
  step: number,
): Rubbish[] {
  const ahead = yard.rubbish.filter((one) => one.x > x && one.x < x + 8);
  const rest = yard.findRest(ahead, pawns, step);
  return rest.filter((one) => one.x === rest[0]?.x);
}
