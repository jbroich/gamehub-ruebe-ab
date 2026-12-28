import { potatoCannon as rules } from "../../../shared/minigames/potato-cannon.ts";

/** Lengths in meters that several parts of the scene share. */

export const wall = {
  left: rules.wallX,
  right: 9.4,
  height: rules.wallHeight,
  /** The wall reaches so far to both sides. */
  halfDepth: rules.halfDepth + 0.75,
} as const;
/** Behind the yard, in front of the hall. */
export const hallZ = -5.6;
