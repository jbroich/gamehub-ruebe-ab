import { crosscutDemo } from "../../../src/client/minigames/crosscut/demo.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const crosscut: Example = {
  // Somebody has held on for too long, and next to it the other team goes on.
  referenceStep: 171,
  seed: 1,
  figureCount: 6,
  own: 0,
  createRandom,
  // The same script as in the explanation, because it shows everything once.
  steer: ({ pawns }) => crosscutDemo.start(pawns.length, 0).steer,
};
