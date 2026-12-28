import {
  juicePress,
  type Press,
  type PressPhase,
} from "../../../shared/minigames/juice-press.ts";

/** Lengths in meters that several parts of the scene share. */

export const plateThickness = 0.5;
/** How high the lower side of a plate hangs, and where it stops. */
export const plateY = { up: 4.15, down: 0.06 } as const;
export const wallZ = -juicePress.halfDepth - 2.4;
/** The part of a fall in which the machine only gives a jerk. */
const jerkShare = 0.34;
const jerkHeight = 0.16;

/** From 0, all the way up, to 1. Slightly below 0 while it takes a run-up. */
export function findDrop(phase: PressPhase, phaseSteps: number): number {
  const { fallSteps, riseSteps } = juicePress;
  switch (phase) {
    case "UP":
      return 0;
    case "FALLING": {
      const share = Math.min(1, phaseSteps / fallSteps);
      const jerk = -jerkHeight / (plateY.up - plateY.down);
      if (share < jerkShare) return jerk * (share / jerkShare);
      const fall = (share - jerkShare) / (1 - jerkShare);
      return jerk + (1 - jerk) * fall * fall;
    }
    case "DOWN":
      return 1;
    case "RISING": {
      const share = Math.min(1, phaseSteps / riseSteps);
      return 1 - share * share * (3 - 2 * share);
    }
  }
}

export function findPlateY({ phase, phaseSteps }: Press, step: number): number {
  // The pawn knows whole steps, and the picture is somewhere in between.
  const before = Math.max(0, phaseSteps - 1);
  const drop = findDrop(phase, before + (step - Math.floor(step)));
  return plateY.up + (plateY.down - plateY.up) * drop;
}
