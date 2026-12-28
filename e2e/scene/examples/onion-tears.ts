import type { OnionTearsDetails } from "../../../src/shared/minigames/onion-tears.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const onionTears: Example = {
  // One of them is about to cry, and the other one pretends that nothing is wrong.
  referenceStep: 92,
  seed: 2,
  figureCount: 2,
  // Two large faces, and neither of them is an onion.
  characters: [1, 4],
  own: 1,
  createRandom,

  /** The one on the left just suffers, the other one is always in time. */
  steer(rules) {
    return (_, step) => {
      const { cuts } = rules.details as OnionTearsDetails;
      const next = cuts.at(-1) ?? 0;
      const isInTime = step >= next && step < next + 2;
      const press: Input = isInTime ? { ...idle, z: 1 } : idle;
      return [idle, cuts.length % 2 === 0 ? press : idle];
    };
  },
};
