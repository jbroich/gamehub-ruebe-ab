import type { Belt } from "../../../shared/minigames/shredder.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { findRideShare } from "../frame/ride-share.ts";

/**
 * The others are shown in the past, but there is only one belt, and that is
 * shown where the own pawn needs it. So whoever stands on a crate would visibly
 * hover next to it. This moves everybody along with the crate they stand on or
 * run against, and leaves alone who is not close to one.
 */
export function rideAlong(
  pawn: Pawn,
  belt: Belt,
  seenStep: number,
  shownStep: number,
): Pawn {
  const moved = belt.distanceAt(shownStep) - belt.distanceAt(seenStep);
  let share = 0;
  for (const item of belt.itemsAt(seenStep)) {
    const besides = Math.abs(pawn.x - item.x) - item.halfWidth;
    const before = Math.abs(pawn.z - item.z) - item.halfDepth;
    share = Math.max(share, findRideShare(besides, before));
  }
  return share > 0 ? { ...pawn, z: pawn.z - moved * share } : pawn;
}
