import type { CranePullDetails } from "../../../src/shared/minigames/crane-pull.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** By how many steps everybody usually misses the blow. */
const habits = [0, 1, -1, 3, 0, 2];
/** Who cannot wait when the hammer gets stuck, and stumbles. */
const impatient = 3;

export const cranePull: Example = {
  // The hammer hits, everybody pulls, and one crate is ahead of the other.
  referenceStep: 291,
  seed: 3,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody pulls once for each blow, always equally early or late. */
  steer(rules) {
    const readDetails = () => rules.details as CranePullDetails;
    return (pawns, step) => {
      const { beats } = readDetails();
      return pawns.map((_, position) => {
        const isPulling = beats.some(
          ({ at, isStuck }) =>
            Math.round(at) + (habits[position] ?? 0) === step &&
            (!isStuck || position === impatient),
        );
        return isPulling ? { ...idle, jump: true } : idle;
      });
    };
  },
};
