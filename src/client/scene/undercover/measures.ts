import { createGround } from "../../../shared/minigames/undercover.ts";
import type { Shot } from "../minigame/minigame-camera.ts";

/** Lengths in meters that several parts of the scene share. */

/** The middle of the window from which somebody looks out. */
export const windowY = 2.85;
export const windowSize = { width: 2.3, height: 1.75 } as const;

/** Where the houses begin. */
export function findHouseZ(figureCount: number): number {
  return -createGround(figureCount).halfDepth - 0.75;
}

/** The whole square and the window, from above, so that nobody hides anybody. */
export function createGameShot(figureCount: number): Shot {
  const { halfWidth } = createGround(figureCount);
  // Everything between the title and the cards for four, and the width for six
  const distance = Math.max(20, 2.36 * halfWidth);
  return {
    position: [0, 0.6 + 0.616 * distance, 0.788 * distance - 0.6],
    target: [0, 0.6, -0.6],
  };
}
