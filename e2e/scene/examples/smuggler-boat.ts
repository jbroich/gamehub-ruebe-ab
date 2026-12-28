import {
  Canal,
  type SmugglerBoatDetails,
} from "../../../src/shared/minigames/smuggler-boat.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

/** So many steps a stroke takes, and the way back. */
const [pullSteps, restSteps] = [17, 14];

export const smugglerBoat: Example = {
  referenceStep: 100,
  seed: 5,
  figureCount: 6,
  own: 0,
  // Whoever is drawn first always sits on the left.
  createRandom: (seed) => {
    let isSeed = true;
    return () => {
      const value = isSeed ? seed / 2 ** 31 : 0;
      isSeed = false;
      return value;
    };
  },

  /** Everybody keeps the rhythm, and whoever steers looks for the way. */
  steer({ details }) {
    const canal = new Canal(details as SmugglerBoatDetails);
    const { crews } = canal.details;
    return (pawns, step) => {
      const inputs: Input[] = pawns.map(() => idle);
      crews.forEach(([left = 0, right = 0, stern = 0], team) => {
        const boat = pawns[left];
        if (!boat) return;
        const next = canal
          .hazardsAt(step)
          .filter(({ x, halfWidth }) => {
            const way = x + halfWidth - boat.x;
            return way > -2 && way - 2 * halfWidth < 11;
          })
          .map(({ z, halfDepth }) => ({ z, reach: halfDepth + 1.1 }));
        const rate = (z: number) =>
          Math.abs(z - boat.z) +
          Math.abs(z - (team === 0 ? 1 : -1.5)) +
          next.filter((one) => Math.abs(one.z - z) < one.reach).length * 20;
        const goal = [-4, -3, -2, -1, 0, 1, 2, 3, 4].reduce((best, z) =>
          rate(z) < rate(best) ? z : best,
        );
        const wanted = Math.max(-0.5, Math.min(0.5, (goal - boat.z) * 0.35));
        const turn = wanted - boat.facingZ;
        const beat = (step + team * 9) % (pullSteps + restSteps);
        const isPulling = beat < pullSteps;
        inputs[left] = { ...idle, jump: isPulling };
        inputs[right] = { ...idle, jump: isPulling };
        inputs[stern] = {
          ...idle,
          z: Math.abs(turn) < 0.05 ? 0 : Math.sign(turn),
        };
      });
      return inputs;
    };
  },
};
