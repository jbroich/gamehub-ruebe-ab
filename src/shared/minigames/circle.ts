// What the games with a round floor have in common.

import { round, type Pawn } from "../movement.ts";

export interface Place {
  readonly x: number;
  readonly z: number;
}

export const middle: Place = { x: 0, z: 0 };

export function findDistance(one: Place, other: Place): number {
  const [x, z] = [one.x - other.x, one.z - other.z];
  // Unlike Math.hypot, this is the same in every browser.
  return Math.sqrt(x * x + z * z);
}

/** The walls of an arena are straight, but not those of a jar or of a pan. */
export function keepInCircle(pawn: Pawn, radius: number): Pawn {
  const distance = findDistance(pawn, middle);
  if (distance <= radius) return pawn;
  const [x, z] = [pawn.x / distance, pawn.z / distance];
  const outward = Math.max(0, pawn.velocityX * x + pawn.velocityZ * z);
  return {
    ...pawn,
    x: round(x * radius),
    z: round(z * radius),
    velocityX: round(pawn.velocityX - x * outward),
    velocityZ: round(pawn.velocityZ - z * outward),
  };
}
