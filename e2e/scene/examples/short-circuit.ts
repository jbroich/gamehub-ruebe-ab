import {
  measureWays,
  walkAlong,
} from "../../../src/client/minigames/short-circuit/demo.ts";
import {
  findGoalSide,
  findSchedule,
  isAcross,
  type ShortCircuitDetails,
} from "../../../src/shared/minigames/short-circuit.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** After so many steps, everybody goes. Not all at once, the way is narrow. */
const patience = [4, 0, 9, 38, 30, 52];
/** Who takes the direct way in which round, by position. That is a mistake. */
const mistakes: readonly (number | undefined)[] = [2, 0, undefined, 3];

export const shortCircuit: Example = {
  // Baron finds out what the others remember, Zunder is almost across.
  referenceStep: 164,
  seed: 41,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody remembers everything, except for one of them in every round. */
  steer(game) {
    let live: readonly number[] = [];
    return (pawns, step) => {
      const { round, live: lit } = game.details as ShortCircuitDetails;
      live = lit ?? live;
      const { opensAt } = findSchedule(round);
      const costs = measureWays(live, findGoalSide(round));
      return pawns.map((pawn, position) => {
        if (step <= opensAt + (patience[position] ?? 0)) return idle;
        const side = findGoalSide(round);
        if (isAcross(pawn, round)) {
          return Math.abs(pawn.x) < 5.6 ? { ...idle, x: side } : idle;
        }
        const isMistaken = mistakes[round.number] === position;
        return isMistaken ? { ...idle, x: side } : walkAlong(pawn, costs, side);
      });
    };
  },
};
