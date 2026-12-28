import type { ClipPlan } from "../clip.ts";

/** Moves the saw as if there was nobody at the other end. */
export const knarzSaw: ClipPlan = {
  keys: [
    [
      0,
      {
        hips: [0, -0.08, -0.2],
        tilt: [-0.12, 0, 0],
        chest: [-0.08, 0, 0],
        leftArm: [
          [-0.47, -0.21, 0.86],
          [-0.59, -0.06, 0.8],
        ],
        rightArm: [
          [-0.45, -0.04, 0.89],
          [-0.58, 0.1, 0.81],
        ],
        leftFoot: [0.36, 0, 0.2, 0],
        rightFoot: [0.36, 0, -0.2, 0],
        crown: [-0.2, 0],
        expression: "STRAINED",
      },
    ],
    [
      1,
      {
        hips: [0, -0.12, 0.2],
        tilt: [0.42, 0, 0],
        chest: [0.24, 0, 0],
        leftArm: [
          [-0.48, 0.61, 0.63],
          [-0.64, 0.65, 0.4],
        ],
        rightArm: [
          [-0.48, 0.75, 0.46],
          [-0.6, 0.74, 0.29],
        ],
        leftFoot: [0.36, 0, 0.2, 0],
        rightFoot: [0.36, 0, -0.2, 0],
        crown: [0.3, 0],
        expression: "STRAINED",
      },
    ],
  ],
};
