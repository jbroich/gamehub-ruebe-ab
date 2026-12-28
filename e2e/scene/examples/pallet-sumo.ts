import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const palletSumo: Example = {
  // Splitter leaves the pallet, planks swim away, and the next two are cracking.
  referenceStep: 146,
  seed: 3,
  figureCount: 2,
  characters: [0, 3],
  own: 0,
  createRandom,

  /** The first one is after the other one, who does not see it coming. */
  steer: () => (pawns, step) => {
    const [first, second] = pawns;
    if (!first || !second) return [];
    const x = second.x - first.x;
    const isClose = Math.abs(x) < 1.7;
    const chase: Input = {
      ...idle,
      x: isClose ? Math.sign(x) * 0.2 : Math.sign(x),
      shove: isClose && step % 2 === 0,
    };
    return [step < 120 ? idle : chase, { ...idle, z: step < 12 ? 0.5 : 0 }];
  },
};
