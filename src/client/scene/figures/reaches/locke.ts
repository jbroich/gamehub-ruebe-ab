import type { ClipPlan } from "../clip.ts";

/** She has cleaned worse things than this with her bare hands. */
export const lockeReach: ClipPlan = {
  loopSeconds: 0.6,
  keys: [
    [
      0,
      {
        leftFoot: [0.24, 0, -0.05, 0],
        rightFoot: [0.24, 0, 0.05, 0],
        hips: [-0.03, 0, 0.04],
        tilt: [0.12, 0.1, -0.05],
        chest: [0.08, 0.1, -0.04],
        leftArm: [
          [0.85, -0.5, 0.15],
          [0.3, -0.9, 0.2],
        ],
        rightArm: [
          [0.04, -0.02, 1],
          [-0.17, -0.02, 0.99],
        ],
        crown: [0.03, -0.04],
        expression: "STRAINED",
      },
    ],
    [
      0.3,
      {
        leftFoot: [0.24, 0, -0.05, 0],
        rightFoot: [0.24, 0, 0.05, 0],
        hips: [-0.041999999999999996, -0.02, 0.04],
        tilt: [0.12, 0.1, -0.065],
        chest: [0.08, 0.1, -0.07],
        leftArm: [
          [0.86, -0.48, 0.12],
          [0.32, -0.88, 0.22],
        ],
        rightArm: [
          [0.07, -0.03, 1],
          [-0.14, -0.02, 0.99],
        ],
        crown: [0.11, -0.1],
        expression: "STRAINED",
      },
    ],
  ],
};
