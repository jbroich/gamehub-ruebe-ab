import type { ClipPlan } from "../clip.ts";

/** Takes the pumpkin personally. */
export const zunderSaw: ClipPlan = {
  keys: [
    [
      0,
      {
        hips: [0, -0.24, -0.24],
        tilt: [-0.16, 0, 0],
        chest: [-0.06, 0, 0],
        leftArm: [
          [-0.17, -0.65, 0.74],
          [-0.33, -0.54, 0.78],
        ],
        rightArm: [
          [-0.2, -0.51, 0.84],
          [-0.35, -0.38, 0.86],
        ],
        leftFoot: [0.22, 0, 0.26, 0],
        rightFoot: [0.22, 0, -0.26, 0],
        crown: [-0.4, 0],
        expression: "STRAINED",
      },
    ],
    [
      1,
      {
        hips: [0, -0.24, 0.1],
        tilt: [0.42, 0, 0],
        chest: [0.2, 0, 0],
        leftArm: [
          [0.31, -0.27, 0.91],
          [-0.71, 0.44, 0.56],
        ],
        rightArm: [
          [0.32, -0.09, 0.94],
          [-0.74, 0.58, 0.34],
        ],
        leftFoot: [0.22, 0, 0.26, 0],
        rightFoot: [0.22, 0, -0.26, 0],
        crown: [0.5, 0],
        expression: "STRAINED",
      },
    ],
  ],
};
