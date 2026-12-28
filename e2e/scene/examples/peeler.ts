import {
  type PeelerDetails,
  stepsOutside,
} from "../../../src/shared/minigames/peeler.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** After so many steps of a round, everybody gives up. One never does. */
const patience = [150, 95, Infinity, 120, 80, 135];

export const peeler: Example = {
  // The roller has got one hand, and peel flies while the others watch.
  referenceStep: 208,
  seed: 26,
  figureCount: 4,
  own: 1,
  createRandom,

  steer(rules) {
    const readDetails = () => rules.details as PeelerDetails;
    return (pawns, step) => {
      const { from = 0 } = readDetails().rounds.at(-1) ?? {};
      return pawns.map((pawn, position) => {
        const isEnough = step - from > (patience[position] ?? 0);
        return { ...idle, jump: isEnough && stepsOutside(pawn) === 0 };
      });
    };
  },
};
