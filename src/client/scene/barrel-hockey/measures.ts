import { barrelHockey } from "../../../shared/minigames/barrel-hockey.ts";

/** Lengths in meters that several parts of the scene share. */

export const wallZ = -6.2;
export const boardHeight = 0.42;
export const boardWidth = 0.34;
/** Everything around the ice lies lower than the ice itself. */
export const floorY = -0.3;
/** Above the opening of a goal. */
export const goalHeight = 1.75;
const { halfLength, radius } = barrelHockey.barrel;
/** From one lid to the other. Its corners are about where the rules say. */
export const barrelLength = 2 * (halfLength + radius) * 0.9;

/** The team on the left is light, the one on the right dark. */
export const teamColors = [
  { main: "#efe4c8", stripe: "#2c93b8" },
  { main: "#2a1c30", stripe: "#e5341c" },
] as const;
