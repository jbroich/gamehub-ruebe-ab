import {
  counters,
  hatches,
  isComplete,
  type LastOrderDetails,
  listMissing,
} from "../../../src/shared/minigames/last-order.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

interface Place {
  readonly x: number;
  readonly z: number;
}

/** In this step, the first one shoves whoever has what is missing. */
const theftStep = 58;

export const lastOrder: Example = {
  // Knarz takes something out of somebody's hands, and it flies to his slip.
  referenceStep: 64,
  seed: 3,
  figureCount: 4,
  characters: [0, 5, 4, 1],
  own: 0,
  createRandom,

  steer(rules) {
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        const details = rules.details as LastOrderDetails;
        const victim = pawns[1];
        if (position === 0 && victim && step > theftStep - 14) {
          const input = walkTo(pawn, victim, 1.2);
          return { ...input, shove: step === theftStep };
        }
        return walkTo(pawn, findGoal(details, position, pawn), 0.1);
      });
  },
};

function findGoal(
  details: LastOrderDetails,
  position: number,
  { x, z }: Pawn,
): Place {
  if (isComplete(details, position)) {
    return hatches[x < 0 ? 0 : 1] ?? { x, z };
  }
  const [next = 0] = listMissing(details, position);
  const counter = counters[next] ?? { x, z };
  const side = counter.z > 0 ? -1 : 1;
  return { x: counter.x, z: counter.z + side * 1.05 };
}

/** Slower and slower, until it is close enough, but always facing there. */
function walkTo({ x, z }: Pawn, goal: Place, close: number): Input {
  const way = { x: goal.x - x, z: goal.z - z };
  const distance = Math.hypot(way.x, way.z);
  if (distance < 0.05) return idle;
  const pace = distance < close ? 0.05 : Math.min(1, distance / 0.4);
  return {
    ...idle,
    x: (way.x / distance) * pace,
    z: (way.z / distance) * pace,
  };
}
