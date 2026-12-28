import {
  directionOf,
  findSpout,
  joints,
  type PipeBurstDetails,
  readNetwork,
} from "../../../src/shared/minigames/pipe-burst.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** How far out everybody pushes. The one of the left team knows about levers. */
const reaches = [2.5, 1.9, 1.5, 2.2];
/** Until somebody has seen where the water goes next, in steps. */
const slowness = [0, 40, 12, 45];
/** Whoever does not jump over pipes but walks around them, through the water. */
const walkers = [false, true, false, false];

export const pipeBurst: Example = {
  // Two strain against each other, and the third one takes a shower.
  referenceStep: 595,
  seed: 0,
  figureCount: 4,
  characters: [2, 0, 3, 5],
  own: 0,
  createRandom,

  steer: (game) => (pawns, step) =>
    pawns.map((pawn, position) => {
      const seen = step - (slowness[position] ?? 0);
      const details = game.details as PipeBurstDetails;
      const { pipe, next } = findSpout(details, Math.max(0, seen));
      const goal = pipe ?? next ?? 1;
      const own = position < pawns.length / 2 ? -1 : 1;
      const isWalker = walkers[position] ?? false;
      const isOnWay = isWalker && Math.abs((joints[goal]?.x ?? 0) - pawn.x) > 1;
      if (isOnWay) return walkAround(pawn, joints[goal]?.x ?? 0);
      return pushPipe(pawn, pawns, goal, own, reaches[position] ?? 2);
    }),
};

function walkAround(pawn: Pawn, x: number): Input {
  const down = 1.7 - pawn.z;
  const z = Math.abs(down) < 0.3 ? 0 : Math.sign(down);
  return { ...idle, x: Math.sign(x - pawn.x), z };
}

/** Walks to the right side of a pipe, jumps over all others and pushes. */
function pushPipe(
  pawn: Pawn,
  pawns: readonly Pawn[],
  pipe: number,
  own: number,
  reach: number,
): Input {
  const joint = joints[pipe];
  if (!joint) return idle;
  const { swings } = readNetwork(pawns);
  const { x, z } = directionOf(swings[pipe] ?? 0);
  const [awayX, awayZ] = [-own * z, own * x];
  const goalX = joint.x + reach * x + 0.95 * awayX - pawn.x;
  const goalZ = joint.z + reach * z + 0.95 * awayZ - pawn.z;
  const along = goalX * x + goalZ * z;
  const across = goalX * awayX + goalZ * awayZ;
  if (Math.abs(along) < 0.4 && across < 0.4 && across > -1) {
    return { ...idle, x: Math.round(-awayX), z: Math.round(-awayZ) };
  }
  const turn = (way: number) => (Math.abs(way) < 0.3 ? 0 : Math.sign(way));
  const [walkX, walkZ] = [turn(goalX), turn(goalZ)];
  const ahead = { x: pawn.x + 1.1 * walkX, z: pawn.z + 1.1 * walkZ };
  const jump = joints.some(
    (_, other) =>
      sideOf(pawn, other, swings) * sideOf(ahead, other, swings) < 0,
  );
  return { ...idle, x: walkX, z: walkZ, jump };
}

/** On which side of a pipe something is, or 0 if it is in front of its end. */
function sideOf(
  place: { x: number; z: number },
  pipe: number,
  swings: readonly number[],
): number {
  const joint = joints[pipe];
  const { x, z } = directionOf(swings[pipe] ?? 0);
  const [fromX, fromZ] = [place.x - (joint?.x ?? 0), place.z - (joint?.z ?? 0)];
  return fromX * x + fromZ * z > 3.4 ? 0 : Math.sign(fromX * z - fromZ * x);
}
