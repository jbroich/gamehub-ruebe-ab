import type { Belt } from "../../../shared/minigames/shredder.ts";
import { bodyRadius, type Pawn } from "../../../shared/movement.ts";

/** Within this distance of a crate or barrel, a pawn gradually goes along. */
const gradualDepth = 1;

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
    // A crate that only passes by carries nobody.
    const width = fade(besides, bodyRadius);
    const depth = fade(before - bodyRadius, gradualDepth);
    share = Math.max(share, width * depth);
  }
  return share > 0 ? { ...pawn, z: pawn.z - moved * share } : pawn;
}

/** From 1 for no distance at all to 0 for the whole length. */
function fade(distance: number, length: number): number {
  return Math.min(1, Math.max(0, 1 - distance / length));
}
