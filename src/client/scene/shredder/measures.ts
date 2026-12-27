import { findHalfWidth, shredder } from "../../../shared/minigames/shredder.ts";

/** Lengths in meters that several parts of the scene share. */

/** The approved picture shows four figures. More of them get a wider belt. */
export const usualHalfWidth = findHalfWidth(4);
export const railWidth = 0.42;
/** Whoever is closer to the machine touches the tips of the teeth. */
export const teethZ = -shredder.halfDepth;
/** The belt goes on behind the camera, so that nobody sees where it begins. */
export const beltEndZ = 17;
/** The hall lies lower than the belt. */
export const floorY = -1.2;
export const wallZ = -10.6;
