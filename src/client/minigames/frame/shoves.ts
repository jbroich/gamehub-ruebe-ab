import { hasFallen, shoveCoolDown } from "../../../shared/movement.ts";
import type { Moment } from "../moment.ts";

/** Whom somebody has just shoved, and who that was. */
export interface Shove {
  readonly position: number;
  readonly by: number;
}

/**
 * Whoever staggers for longer than this was not shoved, but bitten, crushed or
 * thrown, and their game says so itself.
 */
const longestStagger = 13;
/**
 * The own figure is shown a bit ahead of the others, so the one who shoved may
 * already have done so for a third of a second.
 */
const longestAgo = 11;
/** Arms, two bodies, and what the victim has flown since then. */
const widestReach = 3;

/**
 * Finds out from the pawns alone who was just shoved by whom. So every game with
 * shoves answers them in the same way, without doing anything for it.
 */
export function findShoves(
  { pawns }: Moment,
  { pawns: pawnsBefore }: Moment,
): Shove[] {
  return pawns.flatMap((pawn, position) => {
    const before = pawnsBefore[position];
    const isStaggering =
      before !== undefined &&
      pawn.staggerSteps > before.staggerSteps &&
      pawn.staggerSteps <= longestStagger;
    if (!isStaggering || hasFallen(pawn)) return [];
    const [suspect] = pawns
      .map((other, by) => ({
        by,
        distance: Math.hypot(other.x - pawn.x, other.z - pawn.z),
        ago: shoveCoolDown - other.shoveCoolDownSteps,
      }))
      .filter(
        ({ by, distance, ago }) =>
          by !== position && distance <= widestReach && ago <= longestAgo,
      )
      .toSorted((one, other) => one.distance - other.distance);
    return suspect ? [{ position, by: suspect.by }] : [];
  });
}
