/** Lengths in meters that several parts of the scene share. */

export const wallZ = -2.9;
/** Between the figures and the camera. So low that everybody can look over it. */
export const table = { y: 0.56, fromZ: 0.74, toZ: 1.62 } as const;
/** In front of everything else is the place of the player. */
export const counter = { y: 0.34, fromZ: 4, toZ: 5.6 } as const;
export const note = { width: 3, height: 1.5, y: 1.19, z: 4.75 } as const;
/** Left and right of the note is where it can go. */
export const goalX = 2.35;
export const goalZ = 4.55;
/** The signs hang so high that no card covers them, whoever takes part. */
export const signY = counter.y + 0.31;
