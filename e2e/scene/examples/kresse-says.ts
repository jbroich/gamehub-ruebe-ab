import {
  type Command,
  type KresseSaysDetails,
} from "../../../src/shared/minigames/kresse-says.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

const keys: Readonly<Record<Command, Input>> = {
  LEFT: { ...idle, x: -1 },
  RIGHT: { ...idle, x: 1 },
  JUMP: { ...idle, z: -1 },
  DUCK: { ...idle, z: 1 },
};
/** How long everybody needs. The third one also obeys without a "Zack!". */
const delays = [12, 9, 14, 15, 11, 17];
const gullible = 2;

export const kresseSays: Example = {
  // Whoever was quick is in the air, and one still wears what she threw before.
  referenceStep: 254,
  seed: 538,
  figureCount: 4,
  own: 1,
  createRandom,

  steer(rules) {
    return (pawns, step) => {
      const { orders } = rules.details as KresseSaysDetails;
      const { command, shownAt = Infinity, hasZack } = orders.at(-1) ?? {};
      return pawns.map((_, position) => {
        const age = step - shownAt - (delays[position] ?? 0);
        const isMoving = hasZack || position === gullible;
        const isPressing = command && isMoving && age >= 0 && age < 4;
        return isPressing ? keys[command] : idle;
      });
    };
  },
};
