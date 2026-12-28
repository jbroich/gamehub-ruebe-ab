/** Lengths in meters that several parts of the scene share. */

/** How fast everybody walks towards the camera, unless the safe stands still. */
export const walkingSpeed = 1.3;
export const plankWidth = 2.3;
/** Deeper than the safe, so that it stands on nothing else. */
export const plankDepth = 1.5;
/** The safe rolls on these, right on the floor. */
export const wheelRadius = 0.15;
/**
 * Everybody pulls the safe along behind them. So they are across the planks before
 * it is, and anybody can see that those only break below the safe.
 */
export const safeZ = -1.9;
export const wallX = 6.1;
