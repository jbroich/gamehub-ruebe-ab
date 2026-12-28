import { foreman } from "../../../shared/minigames/foreman.ts";

/** Lengths in meters that several parts of the scene share. */

/** Half of what lies between the two rails. */
export const beltHalfDepth = (foreman.laneCount * foreman.laneWidth) / 2;
/** Here, everything falls off the belt. */
export const beltEndX = -(foreman.halfWidth + 0.15);
/** The belt comes out of the wall on the right side. */
export const beltStartX = 13;
/** The hall lies lower than the belt. */
export const floorY = -1.5;
export const wallZ = -7.6;

/** Where whatever falls off the belt ends up. */
export const container = {
  fromX: -9.4,
  toX: beltEndX - 0.35,
  top: -0.25,
  /** So high, it is already filled. */
  filling: -0.75,
} as const;

/** The rail that the cabins hang on. */
export const railY = foreman.cabinHeight + 3.05;
