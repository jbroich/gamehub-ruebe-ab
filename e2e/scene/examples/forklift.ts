import { forkliftDemo } from "../../../src/client/minigames/forklift/demo.ts";
import type { Example } from "./example.ts";

export const forklift: Example = {
  // The first crate is on its way into the store, and the others drive off.
  referenceStep: 66,
  seed: 1,
  figureCount: 6,
  own: 0,
  // Nobody swaps places, so that the picture always shows the same crews.
  createRandom: () => () => 0,

  /** The same as in the example that players see. */
  steer: ({ pawns }) => forkliftDemo.start(pawns.length, 0).steer,
};
