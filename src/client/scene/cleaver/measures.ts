import { type BoardPlan, cleaver } from "../../../shared/minigames/cleaver.ts";

/** Lengths in meters that several parts of the scene share. */

export const wallZ = -8.5;
/** The worktop lies lower than the board on it. */
export const worktopY = -0.55;
/** Whatever sits on a cleaver sits so high above its edge. */
export const spineY = 1.2;
export const bladeLength = 2 * cleaver.blade.halfDepth;

/** Where the flags stand that have made it home. */
export function findFlagPlace(
  index: number,
  goal: number,
  { halfWidth, halfDepth }: BoardPlan,
) {
  const share = goal > 1 ? index / (goal - 1) : 0.5;
  return {
    x: -halfWidth + 0.35,
    z: -halfDepth + 0.35 + share * 2 * (halfDepth - 0.35),
  };
}
