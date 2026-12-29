import {
  columnCount,
  layerOf,
} from "../../../src/shared/minigames/barrel-stack.ts";
import {
  Course,
  handOf,
  type WobblyStackDetails,
} from "../../../src/shared/minigames/wobbly-stack.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** Which barrels they pull, one after another. The last one is a mistake. */
const plan = [10, 4, 7, 3, 1, 5, 8, 0, 2, 6, 9, 11];
/** So long, everybody looks at the stack before they pull. */
const thinkingSteps = 44;

export const wobblyStack: Example = {
  // A layer has given in, and everything comes down on whoever pulled.
  referenceStep: 130,
  seed: 6,
  figureCount: 2,
  own: 0,
  createRandom,

  /** Both know exactly what they want, however bad an idea that is. */
  steer(rules) {
    const course = new Course(rules.details as WobblyStackDetails);
    return (pawns, step) => {
      course.learn((rules.details as WobblyStackDetails).pulls);
      const { phase, turn, since, stack } = course.at(step - 1);
      const target = plan.find((slot) => stack.barrels[slot]);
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
