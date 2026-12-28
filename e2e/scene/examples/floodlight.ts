import {
  countGuards,
  findGaps,
  floodlight as rules,
  type FloodlightDetails,
  readBeams,
} from "../../../src/shared/minigames/floodlight.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

type Spot = readonly [x: number, z: number];

/** Keys towards a place, as somebody on a keyboard would press them. */
function steerTo(from: Spot, to: Spot): Input {
  const [x, z] = [to[0] - from[0], to[1] - from[1]];
  const press = (way: number) => (Math.abs(way) > 0.15 ? Math.sign(way) : 0);
  return { ...idle, x: press(x), z: press(z) };
}

/** Which gap everybody takes, from left to right. */
const ways = [0, 2, 3];

export const floodlight: Example = {
  // One thief has just been blinded, another one still is, and the last one gets
  // away with some loot.
  referenceStep: 235,
  seed: 1,
  figureCount: 4,
  own: 2,
  createRandom,

  steer(game) {
    const readDetails = () => game.details as FloodlightDetails;
    const { figureCount } = readDetails();
    const guards = countGuards(figureCount);
    const gaps = findGaps(figureCount);
    const { containers, loot, safeZ } = rules;
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        if (position < guards) {
          const { spots, active } = readBeams(pawn);
          // Follows whoever comes first, with a single light.
          const target = pawns
            .slice(guards)
            .find(({ staggerSteps, z }) => staggerSteps === 0 && z < 1.4);
          const spot = spots[active];
          if (!spot || !target || step < 40) return idle;
          return steerTo([spot.x, spot.z], [target.x, target.z]);
        }
        // The one in the middle waits and lets the others go first.
        const isWaiting = position === guards + 1 && step < 70;
        const gap = gaps[ways[position - guards] ?? 0] ?? 0;
        if (isWaiting) return idle;
        const hasLoot = readDetails().thieves[position]?.hasLoot ?? false;
        const isInside = pawn.z < containers.z - 1;
        const isAligned = Math.abs(pawn.x - gap) < 0.25;
        const stock = loot.places.toSorted(
          (one, other) => Math.abs(one - gap) - Math.abs(other - gap),
        )[0];
        const goal: Spot =
          hasLoot === isInside
            ? [gap, isAligned ? containers.z - (hasLoot ? -2 : 2) : pawn.z]
            : hasLoot
              ? [pawn.x, safeZ + 0.5]
              : [stock ?? 0, loot.z + 0.4];
        return steerTo([pawn.x, pawn.z], goal);
      });
  },
};
