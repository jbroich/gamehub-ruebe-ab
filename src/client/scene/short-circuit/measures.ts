import {
  roomHalfDepth,
  roomHalfWidth,
} from "../../../shared/minigames/short-circuit.ts";

/** Lengths in meters that several parts of the scene share. */

export const wallZ = -roomHalfDepth - 3.1;
/** Behind the plates, everything stands on a step along the wall. */
export const stepZ = -roomHalfDepth - 0.35;
export const stepHeight = 0.3;
/** Below the plates runs what makes them so dangerous. */
export const pitY = -0.55;
export const railX = roomHalfWidth + 0.25;
