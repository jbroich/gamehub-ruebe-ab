import type {
  MoleDetails,
  MolePrivateDetails,
} from "../../../src/shared/minigames/mole.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { MinigameRules } from "../../../src/shared/minigames/rules.ts";
import type { Example } from "./example.ts";

export const mole: Example = {
  referenceStep: 520,
  seed: 2,
  figureCount: 4,
  characters: [3, 1, 2, 4, 0, 5],
  own: 3,
  createRandom,

  /** Whoever sees the crack is followed by all of the crew, but not by the mole. */
  steer(rules: MinigameRules) {
    return (pawns, step) => {
      const { accusingAt = Infinity } = rules.details as MoleDetails;
      const everybody = pawns.map(
        (_, position) =>
          rules.privateDetailsFor?.(position) as MolePrivateDetails,
      );
      const rotten = everybody.find(({ crack }) => crack.side !== 0)?.crack
        .side;
      return everybody.map(({ isMole }, position) => {
        if (step >= accusingAt) {
          const isPressing = step === Math.round(accusingAt) + 8 * position + 8;
          return { ...idle, x: isPressing ? (position % 2 ? 1 : -1) : 0 };
        }
        return { ...idle, x: (isMole ? 1 : -1) * (rotten ?? 0) };
      });
    };
  },
};
