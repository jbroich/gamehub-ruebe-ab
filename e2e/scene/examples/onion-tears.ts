import type { OnionTearsDetails } from "../../../src/shared/minigames/onion-tears.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const onionTears: Example = {
  // The ring is almost closed, and only one of them still dares to look.
  referenceStep: 229,
  seed: 2,
  figureCount: 2,
  // Two large faces, and neither of them is an onion.
  characters: [1, 4],
  own: 1,
  createRandom,

  /** The one on the left always closes the eyes a bit too early. */
  steer(rules) {
    return (_, step) => {
      const { cut, log } = rules.details as OnionTearsDetails;
      return [13, log.length === 3 ? -9 : 4].map((margin): Input => {
        const closesAt = cut.cutAt - margin;
        return { ...idle, jump: step >= closesAt && step < closesAt + 4 };
      });
    };
  },
};
