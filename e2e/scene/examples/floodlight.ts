import { floodlightDemo } from "../../../src/client/minigames/floodlight/demo.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const floodlight: Example = {
  // One thief has just been caught, and the others get away with their crates.
  referenceStep: 205,
  seed: 1,
  figureCount: 4,
  own: 1,
  createRandom,
  // The same script as in the explanation, because it shows everything once.
  steer(game) {
    const { steer } = floodlightDemo.start(game.pawns.length, 1);
    return (pawns, step) => steer(pawns, step);
  },
};
