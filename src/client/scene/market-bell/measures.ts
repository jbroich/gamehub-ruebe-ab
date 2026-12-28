import { marketBell } from "../../../shared/minigames/market-bell.ts";

/** Lengths in meters that several parts of the scene share. */

/** The frame from which everything hangs stands right behind the two. */
export const frameZ = -0.95;
export const beamY = 3.98;
export const postX = 2.3;
export const wallZ = -6.4;
/** Where the pan and the horn hang, on both sides of the bell. */
export const fakeX = 1.42;
/** One bulb for every point somebody needs, on both posts. */
export const bulbHeights = Array.from(
  { length: marketBell.pointsToWin },
  (_, point) => 2.5 + point * 0.5,
);
