import type { Shot } from "./minigame-camera.ts";

/** Low enough for faces, and high enough to see how far something is away. */
const elevation = (28 * Math.PI) / 180;

/**
 * Shows a round floor, with whoever is closest still above the cards. For a field
 * of view of 34 degrees.
 */
export function createRoundShot(radius: number): Shot {
  const distance = 6.4 + 1.22 * radius;
  const middleZ = 0.62 * radius - 2.55;
  return {
    position: [
      0,
      distance * Math.sin(elevation),
      middleZ + distance * Math.cos(elevation),
    ],
    target: [0, 0, middleZ],
  };
}
