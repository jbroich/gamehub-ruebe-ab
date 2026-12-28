import type {
  MoleDetails,
  MolePrivateDetails,
} from "../../../src/shared/minigames/mole.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { MinigameRules } from "../../../src/shared/minigames/rules.ts";
import type { Example } from "./example.ts";

export const mole: Example = {
  referenceStep: 366,
  seed: 3,
  figureCount: 4,
  characters: [3, 1, 2, 4],
  own: 3,
  createRandom,

  /** Everybody believes their own crack, and the mole believes the opposite. */
  steer(rules: MinigameRules) {
    return (pawns, step) => {
      const { accusingAt = Infinity } = rules.details as MoleDetails;
      return pawns.map((_, position) => {
        const secrets = rules.privateDetailsFor?.(
          position,
        ) as MolePrivateDetails;
        if (step >= accusingAt) {
          const isPressing = step === Math.round(accusingAt) + 8 * position + 8;
          return { ...idle, x: isPressing ? (position % 2 ? 1 : -1) : 0 };
        }
        const { isMole, crack } = secrets;
        return { ...idle, x: isMole ? crack.side : -crack.side };
      });
    };
  },
};
