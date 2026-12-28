import {
  readDial,
  type SafeCrackerSecrets,
} from "../../../src/shared/minigames/safe-cracker.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** How soon somebody notices that the needle trembles, in marks. */
const alertness = [3, 6];

export const safeCracker: Example = {
  // Both have two bolts open, and the own needle trembles at the last one.
  referenceStep: 125,
  seed: 1,
  figureCount: 2,
  characters: [5, 1],
  own: 1,
  createRandom,

  /** Both turn to the right until they are close, and then stop there. */
  steer: (game) => (pawns) =>
    pawns.map((pawn, position) => {
      const secrets = game.privateDetailsFor?.(position) as SafeCrackerSecrets;
      const { catchesAt } = secrets;
      if (catchesAt === undefined) return { ...idle, x: 1 };
      const missing = catchesAt - readDial(pawn);
      const isPast = missing < -(alertness[position] ?? 0);
      if (Math.abs(missing) < 1.2) return idle;
      return { ...idle, x: isPast || missing > 0 ? Math.sign(missing) : 1 };
    }),
};
