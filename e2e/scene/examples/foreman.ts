import {
  type BeltThing,
  findLaneZ,
  foreman as numbers,
  type ForemanDetails,
  Shift,
} from "../../../src/shared/minigames/foreman.ts";
import { countSmallerTeam } from "../../../src/shared/minigames/teams.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

/** Which lanes the cabins aim at, one after the other. A minus means heavy. */
const lanes = [1, 3, 2, 0, 1, -2, 3, 0, 1, 2, -3, 1, 0, 2, 3, 1];
/** Between two orders, in steps. */
const pause = 24;
/** After so many steps, somebody of the crew gives up. */
const energy = [420, 100, 260, 700];

export const foreman: Example = {
  // Zunder jumps over a crate, Baron gives up, and a fridge comes down.
  referenceStep: 140,
  seed: 1,
  figureCount: 4,
  own: 2,
  // The rules draw nothing at all, everything comes from the cabins.
  createRandom: () => () => 0,

  steer(rules) {
    const { figureCount } = rules.details as ForemanDetails;
    const shift = new Shift(figureCount);
    const leaderCount = countSmallerTeam(figureCount);
    return (pawns, step) => {
      shift.update(rules.details as ForemanDetails);
      const things = shift.thingsAt(step).filter(({ y }) => y === 0);
      return pawns.map((pawn, position) => {
        if (position < leaderCount) return lead(pawn, position, step);
        const isTired = step > (energy[position - leaderCount] ?? 0);
        return isTired ? idle : run(pawn, things);
      });
    };
  },
};

function lead(pawn: Pawn, cabin: number, step: number): Input {
  const turn = Math.floor(step / pause) + cabin * 5;
  const order = lanes[turn % lanes.length] ?? 0;
  const missing = findLaneZ(Math.abs(order)) - pawn.z;
  const isThere = Math.abs(missing) < 0.2;
  const isDue = isThere && step % pause > pause / 2;
  return {
    ...idle,
    z: isThere ? 0 : Math.sign(missing),
    jump: isDue && order >= 0,
    shove: isDue && order < 0,
  };
}

/** Jumps over everything in time, and around what is too high for that. */
function run(pawn: Pawn, things: readonly BeltThing[]): Input {
  const [next] = things
    .filter(
      ({ x, z, halfWidth, halfDepth }) =>
        x - halfWidth > pawn.x && Math.abs(z - pawn.z) < halfDepth + bodyRadius,
    )
    .toSorted((one, other) => one.x - other.x);
  if (!next) return { ...idle, x: 1 };
  const gap = next.x - next.halfWidth - pawn.x - bodyRadius;
  if (next.kind === "FRIDGE") {
    const side = next.z > pawn.z ? -1 : 1;
    const isAtEdge = Math.abs(next.z + side * numbers.laneWidth) > 3;
    return { ...idle, x: 1, z: isAtEdge ? -side : side };
  }
  const steps = (gap / Math.max(1, pawn.velocityX)) * stepsPerSecond;
  return { ...idle, x: 1, jump: steps < 8 };
}
