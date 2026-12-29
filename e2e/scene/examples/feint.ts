import {
  type FeintDetails,
  type FeintMove,
  pressMove,
} from "../../../src/shared/minigames/feint.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** What both do, one exchange after the other. */
const plan: readonly (readonly [FeintMove, FeintMove])[] = [
  ["STRIKE", "BLOCK"],
  ["FEINT", "BLOCK"],
];

export const feint: Example = {
  // The one on the left was pointing at nothing, now teeth fly on the right.
  referenceStep: 180,
  seed: 1,
  figureCount: 2,
  // A mountain against a stick, so that everybody sees who is who.
  characters: [0, 3],
  own: 1,
  createRandom,

  /** Both decide soon after they may, without any hesitation. */
  steer: (rules) => (_, step) => {
    const { log, opensAt } = rules.details as FeintDetails;
    const isPressing = step >= opensAt + 20 && step < opensAt + 24;
    const choose = (position: 0 | 1): Input => {
      const move = plan[log.length]?.[position];
      return isPressing && move ? pressMove(move, position) : idle;
    };
    return [choose(0), choose(1)];
  },
};
