import { staggerDuration } from "../../../shared/movement.ts";
import { findShover } from "../../../shared/minigames/shove-watch.ts";
import type { Moment } from "../moment.ts";

/** Whom somebody has just shoved, and who that was. */
export interface Shove {
  readonly position: number;
  readonly by: number;
}

/**
 * Finds out from the pawns alone who was just shoved by whom. So every game with
 * shoves answers them in the same way, without doing anything for it. Whoever
 * staggers for longer than usual was bitten or crushed, and their game says so
 * itself.
 */
export function findShoves(
  { pawns }: Moment,
  { pawns: pawnsBefore }: Moment,
): Shove[] {
  return pawns.flatMap((pawn, position) => {
    const before = pawnsBefore[position];
    const by = before && findShover(before, pawn);
    const isShove = pawn.staggerSteps <= staggerDuration;
    return by !== undefined && isShove ? [{ position, by }] : [];
  });
}
