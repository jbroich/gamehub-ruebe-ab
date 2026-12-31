import {
  columnCount,
  layerOf,
  listSafeSlots,
} from "../../../src/shared/minigames/barrel-stack.ts";
import {
  Course,
  handOf,
  type WobblyStackDetails,
} from "../../../src/shared/minigames/wobbly-stack.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** The bottom comes first, so that the last mistake is a large one. */
const plan = [1, 0, 2, 4, 3, 5, 7, 6, 8, 10, 9, 11];
/** So long, everybody looks at the stack before they pull. */
const thinkingSteps = 44;

export const wobblyStack: Example = {
  // The first barrel is out, the stack wobbles, and every sign can be seen.
  referenceStep: 57,
  seed: 7,
  figureCount: 2,
  own: 0,
  createRandom,

  /** Both know exactly what they want, however bad an idea that is. */
  steer(rules) {
    const course = new Course(rules.details as WobblyStackDetails);
    return (pawns, step) => {
      course.learn((rules.details as WobblyStackDetails).pulls);
      const { phase, turn, since, barrels } = course.at(step - 1);
      const safe = listSafeSlots(barrels);
      const target =
        plan.findLast((slot) => safe.includes(slot)) ??
        plan.find((slot) => barrels[slot]);
      return pawns.map((pawn, position): Input => {
        const isWaiting = phase !== "CHOOSING" || turn !== position;
        // Every second step, all keys are up, because only new presses count.
        if (isWaiting || target === undefined || step % 2 === 0) return idle;
        const { slot } = handOf(pawn, position);
        const rows = layerOf(target) - layerOf(slot);
        if (rows !== 0) return { ...idle, z: -Math.sign(rows) };
        const columns = (target % columnCount) - (slot % columnCount);
        if (columns !== 0) return { ...idle, x: Math.sign(columns) };
        return { ...idle, jump: step - since >= thinkingSteps };
      });
    };
  },
};
