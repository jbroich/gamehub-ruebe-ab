import {
  type BottleHuntDetails,
  counterFromZ,
  findLoad,
  findMachines,
  isAtCounter,
} from "../../../src/shared/minigames/bottle-hunt.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** How many bottles everybody wants before they go to a machine. */
const greed = [9, 5, 7, 3, 6, 4];

export const bottleHunt: Example = {
  // One machine pays, the other one jams, and Zunder carries too much.
  referenceStep: 500,
  seed: 4,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody collects, brings, and one of them prefers to shove. */
  steer(rules) {
    const isBringing = new Set<number>();
    return (pawns, step) => {
      const { bottles, machines, figureCount } =
        rules.details as BottleHuntDetails;
      const places = findMachines(figureCount);
      return pawns.map((pawn, position) => {
        const distanceTo = (place: { x: number; z: number }) =>
          Math.hypot(place.x - pawn.x, place.z - pawn.z);
        const load = findLoad(pawn);
        if (load === 0) isBringing.delete(position);
        if (load >= (greed[position] ?? 5)) isBringing.add(position);
        const side = position % 2;
        const machine = places[side] ?? { x: 0 };
        const isThere = isAtCounter(pawn, machine);
        const isJammed = (machines[side]?.kicksLeft ?? 0) > 0;
        if (isBringing.has(position) && isThere && isJammed) {
          return { ...idle, z: -1, shove: step % 2 === 0 };
        }
        const [closest] = bottles.toSorted(
          (one, other) => distanceTo(one) - distanceTo(other),
        );
        const counter = { x: machine.x, z: counterFromZ + 0.6 };
        const goal = isBringing.has(position) ? counter : (closest ?? counter);
        const rival = pawns.find(
          (other) => other !== pawn && distanceTo(other) < 1.6,
        );
        const isMean = position === 1 && rival && findLoad(rival) > 2;
        const to = isMean ? rival : goal;
        const direction = (missing: number) =>
          Math.abs(missing) < 0.15 ? 0 : Math.sign(missing);
        return {
          ...idle,
          x: direction(to.x - pawn.x),
          z: direction(to.z - pawn.z),
          shove: isMean === true && step % 2 === 0,
        };
      });
    };
  },
};
