import {
  getaway as rules,
  Road,
  wayOf,
  type GetawayDetails,
} from "../../../src/shared/minigames/getaway.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

export const getaway: Example = {
  referenceStep: 116,
  seed: 5,
  figureCount: 6,
  own: 3,
  // Whoever is drawn first always drives.
  createRandom: (seed) => {
    let isSeed = true;
    return () => {
      const value = isSeed ? seed / 2 ** 31 : 0;
      isSeed = false;
      return value;
    };
  },

  /** The light van brakes at first, and the dark one throws what it has. */
  steer({ details }) {
    const road = new Road(details as GetawayDetails);
    const { crews } = road.details;
    return (pawns, step) => {
      const inputs: Input[] = pawns.map(() => idle);
      crews.forEach(([driver = 0, thrower = 0, sweeper = 0], team) => {
        const van = pawns[driver];
        const other = pawns[crews[1 - team]?.[0] ?? 0];
        if (!van || !other) return;
        const blocks = road
          .readBlocks(pawns)
          .filter(({ z }) => z < van.z + 2 && z > van.z - 24);
        const rate = (x: number) =>
          Math.abs(x - van.x) +
          0.6 * Math.abs(x - (team === 0 ? -1 : 1)) +
          blocks.filter((one) => Math.abs(one.x - x) < one.halfWidth + 1.1)
            .length *
            20;
        const goal = [-3.8, -2.6, -1.3, 0, 1.3, 2.6, 3.8].reduce((best, x) =>
          rate(x) < rate(best) ? x : best,
        );
        const missing = goal - van.x - van.velocityX * 0.12;
        const x = Math.abs(missing) < 0.3 ? 0 : Math.sign(missing);
        const isWaiting = team === 0 && step > 20 && step < 75;
        inputs[driver] = { ...idle, x, z: isWaiting ? 1 : 0 };
        const isAhead = wayOf(van) > wayOf(other) + 4;
        const isThrowing = isAhead && step % 34 < 3;
        inputs[thrower] = { ...idle, jump: isThrowing };
        const [next] = road
          .readBallast(pawns, step)
          .filter(({ z }) => z < van.z - rules.broom.ahead)
          .toSorted((one, two) => two.z - one.z);
        const isClose = next !== undefined && van.z - next.z < 4.6;
        const side = next ? Math.sign(Math.round(next.x - van.x)) : 0;
        inputs[sweeper] = { ...idle, x: side, jump: isClose && step % 2 === 0 };
      });
      return inputs;
    };
  },
};
