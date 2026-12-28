import type { ClipPlan } from "../clip.ts";

/** The saw swings him, not the other way around. */
export const splitterSaw: ClipPlan = {
  keys: [
    [
      0,
      {
        hips: [0, -0.26, -0.32],
        tilt: [-0.26, 0, 0],
        chest: [-0.1, 0, 0],
        leftArm: [
          [-0.09, -0.53, 0.84],
          [-0.25, -0.41, 0.88],
        ],
        rightArm: [
          [-0.01, -0.36, 0.93],
          [-0.17, -0.25, 0.95],
        ],
        leftFoot: [0.17, 0, 0.28, 0],
        rightFoot: [0.17, 0, -0.28, 0],
        crown: [-0.8, 0],
        expression: "STRAINED",
      },
    ],
    [
      1,
      {
        hips: [0, -0.24, 0.16],
        tilt: [0.5, 0, 0],
        chest: [0.24, 0, 0],
        leftArm: [
          [0.38, 0.2, 0.9],
          [-0.66, 0.7, 0.26],
        ],
        rightArm: [
          [0.5, 0.42, 0.76],
          [-0.59, 0.79, 0.14],
        ],
        leftFoot: [0.17, 0, 0.28, 0],
        rightFoot: [0.17, 0, -0.28, 0],
        crown: [0.9, 0],
        expression: "STRAINED",
      },
    ],
  ],
};
