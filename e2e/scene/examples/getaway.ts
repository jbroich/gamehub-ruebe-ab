import {
  findJob,
  type GetawayDetails,
  Road,
} from "../../../src/shared/minigames/getaway.ts";
import { idle } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

export const getaway: Example = {
  // The first cars fly, and the next ones come from behind.
  referenceStep: 62,
  seed: 3,
  figureCount: 6,
  own: 1,
  // Whoever is first in a crew always drives.
  createRandom: (seed) => {
    let isSeed = true;
    return () => {
      const value = isSeed ? seed / 2 ** 31 : 0;
      isSeed = false;
      return value;
    };
  },

  /** Everybody goes for the closest car. */
  steer({ details }) {
    const road = new Road(details as GetawayDetails);
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        const { team, job } = findJob(road.details, position);
        const van = road.vanOf(pawns, team);
        const beside = road
          .readChasers(pawns, step)
          .filter(({ z }) => z > 4 && z < 10)
          .map(({ x }) => x - (job === "DRIVER" ? (van?.x ?? 0) : pawn.x))
          .toSorted((one, other) => Math.abs(one) - Math.abs(other))[0];
        if (beside === undefined) return idle;
        const isAligned = Math.abs(beside) < 0.6;
        if (job === "DRIVER") {
          return { ...idle, x: isAligned ? 0 : Math.sign(beside) };
        }
        const isDue = step > 46 + team * 9 && step % 2 === 0;
        return { ...idle, jump: isDue && isAligned };
      });
  },
};
