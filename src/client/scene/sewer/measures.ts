/** Lengths in meters that several parts of the scene share. */

/** Everything in the canal repeats itself after this length. */
export const period = 16;
/** Behind the camera, nobody sees the canal anymore. */
export const farthestBehind = 14;
/** The canal is built up to here, but its end is dark. */
export const farthestAhead = 60;

/** The way for the workers on both sides, above the water. */
export const ledge = { width: 1, height: 0.34 } as const;
/** From here on, the walls lean inwards. */
export const vaultFrom = 2;
export const vaultTop = 6.6;
/** So deep below the covers is the bottom of what falls in. */
export const waterY = -0.06;
