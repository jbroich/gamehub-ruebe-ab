import { crosscut } from "../../../shared/minigames/crosscut.ts";

/** Lengths in meters that several parts of the scene share. */

export const pumpkinRadius = 0.92;
export const wallZ = -3.1;
/** How far each handle is from the middle if the blade is in the middle. */
export const handleX = 1.26;
/** How far the blade goes from there to either side. */
export const bladeReach = 0.25;

export const stationOf = (team: number) =>
  (team === 0 ? -1 : 1) * crosscut.stationX;
