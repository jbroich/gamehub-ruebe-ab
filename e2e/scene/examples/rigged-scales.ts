import {
  countHeld,
  countResting,
  isOpen,
  readPointer,
  type RiggedScalesDetails,
} from "../../../src/shared/minigames/rigged-scales.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** By how much everybody misses the number at which they should let go. */
const mistakes = [-120, 10, 160, 900, -40, 60];

export const riggedScales: Example = {
  // Something hangs on all scales, and two are still filling.
  referenceStep: 522,
  seed: 5,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody fills until they think that it is enough. */
  steer(rules) {
    const readDetails = () => rules.details as RiggedScalesDetails;
    return (pawns, step) => {
      const round = readDetails().rounds.at(-1);
      return pawns.map((pawn, position) => {
        if (!round || !isOpen(round, step) || countResting(pawn) > 0) {
          return idle;
        }
        const { target, fault } = round;
        const lie =
          fault.kind === "NONE"
            ? 0
            : fault.grams * (fault.kind === "STONE" ? 1 : -1);
        const goal = target + lie + (mistakes[position] ?? 0);
        const isEnough =
          countHeld(pawn) > 0 && readPointer(pawn, round) >= goal;
        return { ...idle, jump: !isEnough };
      });
    };
  },
};
