import { foreman, type Shift } from "../../../shared/minigames/foreman.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { findRideShare } from "../frame/ride-share.ts";

/**
 * The others are shown in the past, but there is only one belt, and that is
 * shown where the own pawn needs it. This moves everybody along with whatever
 * they stand on or run against.
 */
export function rideAlong(
  pawn: Pawn,
  shift: Shift,
  seenStep: number,
  shownStep: number,
): Pawn {
  // The cabins hang above the belt and do not care where it goes.
  if (pawn.x > foreman.halfWidth) return pawn;
  let share = 0;
  for (const thing of shift.thingsAt(seenStep)) {
    if (thing.y > 0) continue;
    const besides = Math.abs(pawn.z - thing.z) - thing.halfDepth;
    const before = Math.abs(pawn.x - thing.x) - thing.halfWidth;
    share = Math.max(share, findRideShare(besides, before));
  }
  if (share === 0) return pawn;
  const moved = shift.distanceAt(shownStep) - shift.distanceAt(seenStep);
  return { ...pawn, x: pawn.x - moved * share };
}
