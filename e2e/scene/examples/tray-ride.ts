import { findSide } from "../../../src/shared/minigames/tray-pilot.ts";
import {
  readTray,
  type TrayRun,
} from "../../../src/shared/minigames/tray-ride.ts";
import { idle } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

export const trayRide: Example = {
  referenceStep: 243,
  seed: 3,
  figureCount: 4,
  own: 1,
  // The rules draw nothing but the seed of the ramp, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  /** Everybody finds the way, except for one now and then. */
  steer(rules) {
    const { run } = rules as typeof rules & { run: TrayRun };
    const sides = rules.pawns.map(() => 0);
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        if (readTray(pawn).place > 0) return idle;
        if (step % 5 === position % 5) {
          sides[position] = findSide(run, pawn, step, {
            sight: 11,
            late: 0,
            errorFor: (row) =>
              (row + position) % 4 === 0 ? undefined : 0.3 * (position - 1.5),
          });
        }
        const jump = step % 90 === 20 * position;
        return { ...idle, x: sides[position] ?? 0, jump };
      });
  },
};
