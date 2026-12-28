import { cranePull } from "../../../shared/minigames/crane-pull.ts";

/** Lengths in meters that several parts of the scene share. */

/** All ropes run over it. */
export const beamY = 5.5;
export const beamZ = -0.55;
export const crateX = 1.62;
export const crateZ = -1.05;
export const crateSize = 1.12;
/** From the ground to the lower side of a crate that has made it. */
export const highestCrate = beamY - crateSize - 0.75;
export const hammerZ = -1.45;
/** The top of what the hammer hits, and how far above it can get. */
export const anvilY = 0.72;
export const hammerLift = 2.55;
export const seaZ = -5.2;

/** Where the lower side of a crate is that has come this far in the rules. */
export function findCrateY(height: number): number {
  const { start, top } = cranePull;
  const share = (height - start) / (top - start);
  return 0.06 + Math.min(1.02, share) * (highestCrate - 0.06);
}
