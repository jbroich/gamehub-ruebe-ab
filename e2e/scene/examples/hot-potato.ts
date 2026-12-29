import {
  findPotatoOf,
  type HotPotatoDetails,
} from "../../../src/shared/minigames/hot-potato.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const hotPotato: Example = {
  // It glows, and whoever has it is about to get rid of it.
  referenceStep: 225,
  seed: 4,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Straight after the closest one, and everybody else out of the way. */
  steer(rules) {
    return (pawns, step) => {
      const details = rules.details as HotPotatoDetails;
      const has = (position: number) =>
        findPotatoOf(details, position, step) !== undefined;
      return pawns.map((me, position): Input => {
        const [closest] = pawns
          .filter((_, at) => at !== position && has(at) !== has(position))
          .toSorted((one, other) => wayTo(me, one) - wayTo(me, other));
        if (!closest || wayTo(me, closest) > 5) return idle;
        const side = has(position) ? 1 : -1;
        const goal = {
          x: side * (closest.x - me.x) - (side < 0 ? 0.5 * me.x : 0),
          z: side * (closest.z - me.z) - (side < 0 ? 0.9 * me.z : 0),
        };
        const length = Math.hypot(goal.x, goal.z) || 1;
        return { ...idle, x: goal.x / length, z: goal.z / length };
      });
    };
  },
};

function wayTo(one: Pawn, other: Pawn): number {
  return Math.hypot(one.x - other.x, one.z - other.z);
}
