import { createScript } from "../../../src/client/minigames/last-order/demo.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const lastOrder: Example = {
  // Knarz takes something off the counter of the one next to them.
  referenceStep: 150,
  seed: 3,
  figureCount: 4,
  characters: [0, 5, 4, 1, 2, 3],
  own: 0,
  createRandom,
  // The same story as in the explanation.
  steer: (rules) => createScript(rules, 0),
};
