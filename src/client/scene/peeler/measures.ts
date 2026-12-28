import { peeler } from "../../../shared/minigames/peeler.ts";

/** Lengths in meters that several parts of the scene share. */

export const tableY = 0.62;
export const tableFrontZ = 1.2;
export const tableBackZ = 0.42;
/** Where the hands lie, to the right of the middle of a figure. */
export const handX = 0.3;
export const handZ = 0.72;
export const rollerRadius = 0.16;
/** The lowest point the axle gets to, and how far above it can get. */
export const rollerY = 0.94;
export const rollerLift = 1.5;
export const wallZ = -2.6;

/** From the middle of the machine to its end. */
export function findHalfWidth(figureCount: number): number {
  return (figureCount * peeler.distance) / 2 + 0.15;
}
