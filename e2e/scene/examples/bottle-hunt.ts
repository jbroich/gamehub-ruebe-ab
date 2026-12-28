import {
  type BottleHuntDetails,
  findLoad,
  findMachines,
} from "../../../src/shared/minigames/bottle-hunt.ts";
import {
  findDistance,
  type Place,
} from "../../../src/shared/minigames/circle.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** How many bottles everybody wants before they go to a machine. */
const greed = [9, 5, 7, 4, 6, 8];

export const bottleHunt: Example = {
  referenceStep: 420,
  seed: 4,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody collects, and brings it to a machine nobody else is at. */
  steer(rules) {
    const isBringing = new Set<number>();
    return (pawns, step) => {
      const { bottles, figureCount } = rules.details as BottleHuntDetails;
      const counters = findMachines(figureCount).map(({ counter }) => counter);
      return pawns.map((pawn, position) => {
        const load = findLoad(pawn);
        if (load === 0) isBringing.delete(position);
        if (load >= (greed[position] ?? 5)) isBringing.add(position);
        const goals = isBringing.has(position)
          ? counters
          : bottles.filter((bottle) => bottle.step <= step + 12);
        const others = pawns.filter((other) => other !== pawn);
        const rate = (goal: Place) =>
          findDistance(goal, pawn) +
          4 * others.filter((other) => findDistance(goal, other) < 2).length;
        const [goal] = goals.toSorted((one, other) => rate(one) - rate(other));
        if (!goal) return idle;
        const reach = isBringing.has(position) ? 0.5 : 0.15;
        const direction = (missing: number) =>
          Math.abs(missing) < reach ? 0 : Math.sign(missing);
        return {
          ...idle,
          x: direction(goal.x - pawn.x),
          z: direction(goal.z - pawn.z),
        };
      });
    };
  },
};
