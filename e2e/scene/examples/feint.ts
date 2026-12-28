import type { FeintMove } from "../../../src/shared/minigames/feint.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

const keys: Readonly<Record<FeintMove, Input>> = {
  STRIKE: { ...idle, x: -1 },
  BLOCK: { ...idle, z: 1 },
  FEINT: { ...idle, x: 1 },
};

/** What both do, one exchange after the other. */
const plan: readonly (readonly [FeintMove, FeintMove])[] = [
  ["STRIKE", "FEINT"],
  ["STRIKE", "BLOCK"],
  ["FEINT", "BLOCK"],
  ["STRIKE", "STRIKE"],
];

export const feint: Example = {
  // The one on the left was pointing at nothing, now teeth fly on the right.
  referenceStep: 169,
  seed: 1,
  figureCount: 2,
  // A mountain against a stick, so that everybody sees who is who.
  characters: [0, 3],
  own: 1,
  createRandom,

  /** Both decide one second after they may, without any hesitation. */
  steer: () => {
    let step = 0;
    const choose = (position: 0 | 1): Input => {
      const exchange = Math.floor((step - 20) / 60);
      const isPressing = step >= 20 && (step - 20) % 60 < 4;
      const move = plan[exchange]?.[position];
      return isPressing && move ? keys[move] : idle;
    };
    return () => {
      step++;
      return [choose(0), choose(1)];
    };
  },
};
