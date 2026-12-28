import {
  Canal,
  type SewerDetails,
  type SewerObstacle,
} from "../../../src/shared/minigames/sewer.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

/** From this step on, somebody does not react anymore. */
const attention = [300, Infinity, 176, 60, 240, 150];

export const sewer: Example = {
  // Two duck below the pipe, Baron already comes up again and Splitter has other
  // things on his mind. The next fatberg is in sight.
  referenceStep: 178,
  seed: 11,
  figureCount: 4,
  own: 1,
  // The rules draw nothing but the seed of the canal, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  /** Everybody stays in their lane and reacts in time, as long as they look. */
  steer({ details, pawns: starts }) {
    const { seed, figureCount } = details as SewerDetails;
    const canal = new Canal(seed, figureCount);
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        const lane = starts[position]?.x ?? 0;
        const isLooking = step <= (attention[position] ?? 0);
        const obstacles = isLooking ? canal.obstaclesAt(step) : [];
        return react(pawn, lane, obstacles, canal.speedAt(step));
      });
  },
};

function react(
  pawn: Pawn,
  lane: number,
  obstacles: readonly SewerObstacle[],
  speed: number,
): Input {
  const back = steerTo(pawn, lane);
  const next = obstacles.find(
    ({ z, halfDepth }) => z - halfDepth < pawn.z + 0.4,
  );
  if (!next) return back;
  const seconds = (pawn.z - next.z - next.halfDepth) / speed;
  const besides = lane - next.x;
  const isInTheWay = Math.abs(besides) < next.halfWidth + 0.5;
  if (next.kind === "FATBERG" && isInTheWay && seconds < 1) {
    return steerTo(pawn, next.x + (besides < 0 ? -1.15 : 1.15));
  }
  if (seconds > 0.26) return back;
  if (next.kind === "PIPE") return { ...back, z: 1 };
  return { ...back, jump: next.kind !== "FATBERG" && isInTheWay };
}

function steerTo({ x }: Pawn, goal: number): Input {
  const missing = goal - x;
  return { ...idle, x: Math.abs(missing) < 0.12 ? 0 : Math.sign(missing) };
}
