import { WayFinder } from "../../../src/server/minigames/way-finder.ts";
import {
  listObstacles,
  nightWatchman as rules,
  type NightWatchmanDetails,
  watchAt,
} from "../../../src/shared/minigames/night-watchman.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** Who never stops, and will be sorry. */
const reckless = 2;
/** After so many steps, everybody begins. A crowd would hide itself. */
const starts = [0, 14, 34, 52, 70, 84];

export const nightWatchman: Example = {
  // Baron is caught with a sack, while the others freeze where they are.
  referenceStep: 303,
  seed: 60,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody sneaks to the cash box and back, as long as he sleeps. */
  steer(rulesOfRound) {
    const readDetails = () => rulesOfRound.details as NightWatchmanDetails;
    const wayFinder = new WayFinder(rules, listObstacles(readDetails().cover));
    return (pawns, step) => {
      const { watch, thieves } = readDetails();
      const isAsleep = watchAt(watch, step - 6).state === "ASLEEP";
      return pawns.map((pawn, position) => {
        const isWaiting = !isAsleep && position !== reckless;
        if (isWaiting || step < (starts[position] ?? 0)) return idle;
        const goal = thieves[position]?.hasLoot
          ? { x: rules.startX, z: pawn.z }
          : { x: rules.box.x - 1.2, z: 0 };
        const way = wayFinder.directionTo(goal, pawn);
        if (!way) return { ...idle, x: Math.sign(goal.x - pawn.x) };
        const [x, z] = [way.x, way.z].map((share) =>
          Math.abs(share) > 0.38 ? Math.sign(share) : 0,
        ) as [number, number];
        return { ...idle, x, z };
      });
    };
  },
};
