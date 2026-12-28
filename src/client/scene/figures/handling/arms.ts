import type { LimbPose } from "../pose.ts";

// Whoever handles something heavy does it like everybody else. What tells the
// gang apart is everything around their arms.

/** Down and to the front, with the palm on something as high as a crate. */
export const pushing: LimbPose = [
  [0.28, -0.62, 0.8],
  [-0.12, -0.2, 1],
];

/** High enough for whatever comes flying. */
export const reaching: LimbPose = [
  [0.62, -0.28, 0.72],
  [-0.05, 0.42, 0.92],
];

/** Something wide between both palms. */
export const holding: LimbPose = [
  [0.5, -0.62, 0.62],
  [-0.22, 0.02, 1],
];

/** Down and to the back, with the thing still in them. */
export const swungBack: LimbPose = [
  [0.45, -0.95, -0.05],
  [-0.15, -0.45, 0.9],
];

/** To where it flies. */
export const thrownAhead: LimbPose = [
  [0.32, 0.18, 0.95],
  [0.05, 0.5, 0.88],
];
