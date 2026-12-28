import {
  juicePress,
  type Press,
} from "../../../shared/minigames/juice-press.ts";

/** Lengths in meters that several parts of the scene share. */

export const plateThickness = 0.5;
/** How high the lower side of a plate hangs, and where it stops. */
export const plateY = { up: 4.3, down: 0.06 } as const;
export const wallZ = -juicePress.halfDepth - 2.4;
/** So high, everybody reaches with everything on their head. */
export const tallest = 2.05;
const { shakeSteps, fallSteps, riseSteps } = juicePress;

/**
 * How high the lower side of a plate is.
 * @param step With fractions. The pawn only knows whole steps, and the picture is
 * on its way to the one that the pawn already tells.
 */
export function findPlateY({ phase, phaseSteps }: Press, step: number): number {
  const progress = phaseSteps - 1 + (step - Math.floor(step));
  switch (phase) {
    case "UP":
      return phaseSteps > 0 ? plateY.up : rise(riseSteps + progress);
    case "FALLING":
      return fall(progress);
    case "DOWN":
      return phaseSteps > 0 ? plateY.down : fall(fallSteps + progress);
    case "RISING":
      return phaseSteps > 0 ? rise(progress) : plateY.down;
  }
}

const height = plateY.up - plateY.down;

function fall(steps: number): number {
  const share = (steps - shakeSteps) / (fallSteps - shakeSteps);
  // First it only trembles, and everybody looks up.
  if (share <= 0) return plateY.up + 0.05 * Math.sin(steps * 2.6);
  return plateY.up - height * Math.min(1, share) ** 2;
}

function rise(steps: number): number {
  const share = Math.min(1, Math.max(0, steps / riseSteps));
  return plateY.down + height * share * share * (3 - 2 * share);
}

/** How far the holes of a new plate have opened, from 0 to 1. */
export function findOpening(
  { phase, phaseSteps, plate }: Press,
  step: number,
): number {
  // The first one has been hanging there all the time.
  if (phase !== "UP" || plate === 0) return 1;
  const progress = phaseSteps - 1 + (step - Math.floor(step));
  return Math.min(1, Math.max(0.02, progress / 7));
}
