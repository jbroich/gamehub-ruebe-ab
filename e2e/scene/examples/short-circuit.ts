import {
  findGoalSide,
  findPlate,
  findPlateCenter,
  findSchedule,
  isAcross,
  shortCircuit as rules,
  type ShortCircuitDetails,
} from "../../../src/shared/minigames/short-circuit.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

const { columnCount, rowCount } = rules;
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

/** How many plates it takes from each one to the goal. */
function measureWays(live: readonly number[], side: number): number[] {
  const last = side > 0 ? columnCount - 1 : 0;
  const costs = Array.from({ length: columnCount * rowCount }, () => Infinity);
  for (let pass = 0; pass < costs.length; pass++) {
    for (const plate of costs.keys()) {
      if (live.includes(plate)) continue;
      const isLast = plate % columnCount === last;
      const nearest = Math.min(
        ...neighborsOf(plate).map((next) => costs[next] ?? Infinity),
      );
      costs[plate] = isLast ? 1 : 1 + nearest;
    }
  }
  return costs;
}

function walkAlong(pawn: Pawn, costs: readonly number[], side: number): Input {
  const plate = findPlate(pawn);
  const costOf = (one: number) => costs[one] ?? Infinity;
  const first = side > 0 ? 0 : columnCount - 1;
  const choices =
    plate === undefined
      ? Array.from({ length: rowCount }, (_, row) => row * columnCount + first)
      : neighborsOf(plate);
  const [next] = choices.toSorted((one, other) => costOf(one) - costOf(other));
  if (next === undefined) return idle;
  const here = plate === undefined ? undefined : findPlateCenter(plate);
  const isLeaving = plate !== undefined && costOf(plate) === 1;
  const there = findPlateCenter(next);
  const isTurn = here !== undefined && !isLeaving && here.x === there.x;
  const goal = isTurn ? here.x : isLeaving && here ? here.z : there.z;
  const missing = goal - (isTurn ? pawn.x : pawn.z);
  const isAligned = Math.abs(missing) < 0.3;
  if (isTurn) {
    return isAligned
      ? { ...idle, z: Math.sign(there.z - here.z) }
      : { ...idle, x: Math.sign(missing) };
  }
  return isAligned ? { ...idle, x: side } : { ...idle, z: Math.sign(missing) };
}

function neighborsOf(plate: number): number[] {
  const column = plate % columnCount;
  return [
    ...(column > 0 ? [plate - 1] : []),
    ...(column < columnCount - 1 ? [plate + 1] : []),
    ...[plate - columnCount, plate + columnCount],
  ].filter((next) => next >= 0 && next < columnCount * rowCount);
}
