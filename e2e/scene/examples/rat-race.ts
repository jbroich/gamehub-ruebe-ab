import {
  readRat,
  Yard,
  type RatRaceDetails,
} from "../../../src/shared/minigames/rat-race.ts";
import { idle } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

export const ratRace: Example = {
  referenceStep: 453,
  seed: 8,
  figureCount: 4,
  own: 1,
  // The rules draw nothing but the seed of the yard, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  /** Everybody takes the closest gap, one of them bites, and one likes cheese. */
  steer({ details }) {
    const yard = new Yard((details as RatRaceDetails).seed);
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        const next = yard
          .rubbishBetween(pawn.x, pawn.x + 7)
          .filter(({ kind }) => kind !== "FENCE");
        const row = next.filter(({ x }) => x === next[0]?.x);
        const food = yard.spots.filter(
          ({ kind, x }) => kind === "FOOD" && x > pawn.x && x < pawn.x + 7,
        );
        const lane = (position - 1.5) * 1.2;
        const rate = (z: number) =>
          Math.abs(z - lane) +
          Math.abs(z - pawn.z) +
          (row.some((one) => Math.abs(one.z - z) < 1.3) ? 20 : 0) +
          (position !== 2 && food.some((one) => Math.abs(one.z - z) < 1.1)
            ? 10
            : 0);
        const goal = [-3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3].reduce((best, z) =>
          rate(z) < rate(best) ? z : best,
        );
        const missing = goal - pawn.z;
        const low = yard
          .rubbishBetween(pawn.x, pawn.x + 3)
          .find(
            ({ x, z, halfDepth, halfWidth, height }) =>
              height < 1 &&
              Math.abs(z - pawn.z) < halfDepth + 0.5 &&
              x - halfWidth - pawn.x < 2,
          );
        const isEating = readRat(pawn).appetite > 0;
        return {
          ...idle,
          z: Math.abs(missing) < 0.25 ? 0 : Math.sign(missing),
          jump: isEating ? step % 8 < 2 : low !== undefined,
          shove: position === 1 && step % 90 === 80,
        };
      });
  },
};
