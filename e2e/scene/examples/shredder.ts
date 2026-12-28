import {
  Belt,
  type ShredderDetails,
} from "../../../src/shared/minigames/shredder.ts";
import { idle } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

/** After so many steps, somebody gives up. Only the own figure never does. */
const energy = [300, Infinity, 190, 40, 90, 240];

export const shredder: Example = {
  // Splitter flies through the hall in slices, the others run, and the next crate
  // is announced and arrives.
  referenceStep: 160,
  seed: 7,
  figureCount: 4,
  own: 1,
  // The rules draw nothing but the seed of the belt, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  /** Everybody runs and jumps over what is in the way, as long as they can. */
  steer({ details }) {
    const { seed, figureCount } = details as ShredderDetails;
    const belt = new Belt(seed, figureCount);
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        const next = belt
          .itemsAt(step)
          .filter(
            (item) =>
              item.z - item.halfDepth > pawn.z &&
              Math.abs(item.x - pawn.x) < item.halfWidth + 0.5,
          )
          .toSorted((one, other) => one.z - other.z)[0];
        const gap = next ? next.z - next.halfDepth - pawn.z - 0.5 : Infinity;
        const isTired = step > (energy[position] ?? 0);
        return {
          ...idle,
          x: 0,
          z: isTired ? 0 : 1,
          jump: gap < 1.3 && !isTired,
        };
      });
  },
};
