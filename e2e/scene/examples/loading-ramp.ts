import {
  findPlatform,
  type LoadingRampDetails,
  Ramp,
} from "../../../src/shared/minigames/loading-ramp.ts";
import { hasFallen, idle, type Pawn } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const loadingRamp: Example = {
  // Splitter leaves on the roof of a truck, and Knarz stands in the spotlight.
  referenceStep: 645,
  seed: 3,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody goes after the one to the right, and shoves whenever possible. */
  steer(rules) {
    const ramp = new Ramp(rules.details as LoadingRampDetails);
    return (pawns, step) => {
      ramp.details = rules.details as LoadingRampDetails;
      return pawns.map((pawn, position) => {
        if (hasFallen(pawn)) return idle;
        const others = pawns.filter(
          (other, index) => index !== position && !hasFallen(other),
        );
        const distanceTo = (other: Pawn) =>
          Math.hypot(other.x - pawn.x, other.z - pawn.z);
        const [rival] = others.toSorted(
          (one, other) => distanceTo(one) - distanceTo(other),
        );
        if (!rival || step < 40 * position) return idle;
        const isClose = distanceTo(rival) < 1.6;
        const x = Math.abs(rival.x - pawn.x) < 0.3 ? 0 : rival.x - pawn.x;
        const z = Math.abs(rival.z - pawn.z) < 0.3 ? 0 : rival.z - pawn.z;
        const ahead = { x: pawn.x + Math.sign(x) * 0.5, z: pawn.z };
        const isAtHole =
          findPlatform(ahead, ramp.platformsAt(step)) === undefined;
        return {
          x: Math.sign(x),
          z: Math.sign(z),
          jump: isAtHole,
          shove: isClose && (step + position * 7) % 30 === 0,
        };
      });
    };
  },
};
