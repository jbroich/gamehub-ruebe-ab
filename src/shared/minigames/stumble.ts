import { type Pawn, round } from "../movement.ts";

/**
 * Lets whoever has just shoved somebody lose their own balance for a moment, so
 * that a shove is a risk instead of the only way to win. Right after moving.
 * @param before The same pawn before the step.
 * @param speed In meters per second. After the victim, or back if it is below 0.
 */
export function stumble(
  pawn: Pawn,
  before: Pawn,
  speed: number,
  steps: number,
): Pawn {
  const hasHit =
    pawn.stopSteps !== undefined &&
    before.stopSteps === undefined &&
    // Whoever was hit at the same time already flies.
    pawn.shovedBy === undefined;
  // In the air, nobody can stumble.
  if (!hasHit || pawn.velocityY !== 0) return pawn;
  return {
    ...pawn,
    velocityX: round(pawn.facingX * speed),
    velocityZ: round(pawn.facingZ * speed),
    staggerSteps: steps,
  };
}
