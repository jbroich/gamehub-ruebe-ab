import { smugglerBoatDemo } from "../../../src/client/minigames/smuggler-boat/demo.ts";
import { beats } from "../../../src/shared/minigames/smuggler-boat.ts";
import type { Example } from "./example.ts";

const [, , , , fifth = 0] = beats;

export const smugglerBoat: Example = {
  // The whole crew has just pulled together.
  referenceStep: fifth + 6,
  seed: 1,
  figureCount: 6,
  own: 0,
  // Whoever is drawn first always sits at the bow.
  createRandom: () => () => 0,

  /** The same as in the example that players see. */
  steer: ({ pawns }) => smugglerBoatDemo.start(pawns.length, 0).steer,
};
