import {
  findBay,
  findBayCenter,
  findBayOf,
  findSchedule,
  type Shelf,
  type StocktakingDetails,
} from "../../../src/shared/minigames/stocktaking.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** Until somebody has compared both shelves, in steps. */
const slowness = [30, 14, 45, 22, 36, 26];
/** Some always believe in the bay next to it, by position. */
const mistakes = [0, 0, 1, 0, 1, 0];

export const stocktaking: Example = {
  // The solution is there: some have run to the right bay, others have not.
  referenceStep: 823,
  seed: 7,
  figureCount: 4,
  own: 1,
  createRandom,

  steer(game) {
    let known: Shelf = [];
    return (pawns, step) => {
      const { round, before, after } = game.details as StocktakingDetails;
      known = before ?? known;
      const { reopensAt } = findSchedule(round);
      const place = after?.findIndex((good, index) => good !== known[index]);
      return pawns.map((pawn, position) => {
        const isSure = step > reopensAt + (slowness[position] ?? 0);
        const right =
          place === undefined || !isSure ? undefined : findBayOf(place);
        const wrong = (right ?? 0) + ((right ?? 0) > 1 ? -1 : 1);
        const bay = mistakes[position] ? wrong : right;
        // Everybody has a place of their own, so that they do not push.
        const lane = (position % 3) * 1.1 - 1.1;
        const goalX = right === undefined ? 0 : findBayCenter(bay ?? 0);
        const x = goalX + (position % 2 ? 0.6 : -0.6) - pawn.x;
        const z = lane - pawn.z;
        const isThere = right !== undefined && findBay(pawn) === bay;
        return {
          ...idle,
          x:
            Math.abs(x) < 0.25 || (isThere && Math.abs(x) < 0.5)
              ? 0
              : Math.sign(x),
          z: Math.abs(z) < 0.25 ? 0 : Math.sign(z),
        };
      });
    };
  },
};
