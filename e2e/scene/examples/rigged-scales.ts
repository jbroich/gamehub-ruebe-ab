import {
  countHeld,
  isOpen,
  countResting,
  type RiggedScalesDetails,
  weigh,
} from "../../../src/shared/minigames/rigged-scales.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** At which share of the target everybody lets go. The last one never does. */
const habits = [0.9, 1.01, 0.8, 2, 0.97, 1.12];

export const riggedScales: Example = {
  // Two are still filling, one has let go, and stones hang below all scales.
  referenceStep: 350,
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
        const goal = round.target * (habits[position] ?? 1);
        const isEnough = weigh(round.goods, countHeld(pawn)) >= goal;
        return { ...idle, jump: !isEnough };
      });
    };
  },
};
