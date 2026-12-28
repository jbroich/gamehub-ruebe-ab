import { findRidden, type Jar } from "../../../shared/minigames/pickle-jar.ts";
import type { Pawn } from "../../../shared/movement.ts";

/**
 * The others are shown in the past, but every slice is only there once, and it
 * is shown where the own pawn needs it. This moves everybody along with the
 * slice they stand on.
 */
export function rideAlong(
  pawn: Pawn,
  jar: Jar,
  seenStep: number,
  shownStep: number,
): Pawn {
  const from = findRidden(pawn, jar.slicesAt(seenStep));
  if (!from) return pawn;
  const to = jar.sliceAt(from.index, shownStep);
  return {
    ...pawn,
    x: pawn.x + to.x - from.x,
    y: to.isUnder ? pawn.y : to.height,
    z: pawn.z + to.z - from.z,
  };
}
