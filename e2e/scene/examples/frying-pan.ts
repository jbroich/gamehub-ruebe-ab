import {
  type FryingPanDetails,
  isGlowing,
  Pan,
} from "../../../src/shared/minigames/frying-pan.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** Who goes for which spot, whoever else is there. */
const taste = [0, 1, 0, 0, 1, 1];

export const fryingPan: Example = {
  // It glows, and Knarz is one too many for the spot on the right.
  referenceStep: 246,
  seed: 2,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody gets to a spot, and most of them stay there. */
  steer(rules) {
    const pan = new Pan(rules.details as FryingPanDetails);
    return (pawns, step) => {
      pan.details = rules.details as FryingPanDetails;
      const spots = pan.spotsAt(step);
      return pawns.map((pawn, position) => {
        const spot = spots[(taste[position] ?? 0) % Math.max(1, spots.length)];
        const goal = spot ?? { x: 0, z: 0 };
        const direction = (missing: number) =>
          Math.abs(missing) < 0.3 ? 0 : Math.sign(missing);
        return {
          ...idle,
          x: direction(goal.x - pawn.x),
          z: direction(goal.z - pawn.z),
          shove: position === 2 && !isGlowing(step) && step % 40 === 20,
        };
      });
    };
  },
};
