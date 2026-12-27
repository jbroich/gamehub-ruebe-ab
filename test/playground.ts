// An empty plane to try out walking and shoving. Stands in for the board until it
// exists, see PLAN.md 1.6.

import {
  createPawn,
  movePawns,
  type Arena,
  type MovePawns,
  type Pawn,
} from "../src/shared/movement.ts";

export const playground: Arena = { halfWidth: 7, halfDepth: 4, edge: "WALL" };

const startPoints = [
  { x: -3, z: -1.5 },
  { x: 3, z: 1.5 },
  { x: 3, z: -1.5 },
  { x: -3, z: 1.5 },
  { x: 0, z: -3 },
  { x: 0, z: 3 },
];

export function createPlaygroundPawns(count: number): Pawn[] {
  return startPoints.slice(0, count).map(({ x, z }) => createPawn(x, z));
}

export const moveOnPlayground: MovePawns = (pawns, inputs) =>
  movePawns(pawns, inputs, playground);
