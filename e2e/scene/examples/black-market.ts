import type {
  BlackMarketDetails,
  BlackMarketPrivateDetails,
} from "../../../src/shared/minigames/black-market.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** What everybody bids, one crate after the other. */
const plan: readonly (readonly number[])[] = [
  [3, 5, 2, 4, 6, 1],
  [7, 2, 4, 6, 3, 5],
  [2, 3, 6, 1, 4, 5],
  [4, 6, 1, 3, 2, 5],
];
/** Long enough that a crate has landed and everybody has seen it. */
const doneAfter = 75;

export const blackMarket: Example = {
  // The second crate, because it has a crack.
  referenceStep: 340,
  seed: 7,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody bids what the plan says, no matter what they see. */
  steer(rules) {
    const press = (position: number, step: number): Input => {
      const { log, opensAt } = rules.details as BlackMarketDetails;
      const { bid } = rules.privateDetailsFor?.(
        position,
      ) as BlackMarketPrivateDetails;
      const goal = plan[log.length]?.[position] ?? 0;
      if (step >= opensAt + doneAfter + 3 * position) {
        return { ...idle, jump: true };
      }
      return bid < goal && step % 3 === 0 ? { ...idle, x: 1 } : idle;
    };
    return (pawns, step) => pawns.map((_, position) => press(position, step));
  },
};
