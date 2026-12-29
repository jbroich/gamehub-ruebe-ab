import type { SausageRopeDetails } from "../../../src/shared/minigames/sausage-rope.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** So long before a sweep, whoever is awake jumps. */
const lead = 8;

export const sausageRope: Example = {
  // The chain is on the ground, three are above it, and one is not.
  referenceStep: 64,
  seed: 2,
  figureCount: 4,
  own: 1,
  createRandom,

  /** In every sweep, somebody else dreams. */
  steer(rules) {
    return (pawns, step) => {
      const { swings, sweepCount } = rules.details as SausageRopeDetails;
      const next = swings.find(({ fall }) => fall && fall.to >= step)?.fall;
      return pawns.map((_, position): Input => {
        const isDreaming = position === (sweepCount * 2) % pawns.length;
        const left = next ? next.to - step : Infinity;
        const jump = !isDreaming && left <= lead && left > lead - 4;
        return { ...idle, jump };
      });
    };
  },
};
