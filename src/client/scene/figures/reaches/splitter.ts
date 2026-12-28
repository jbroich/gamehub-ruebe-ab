import type { ClipPlan } from "../clip.ts";

/** Every leaf on him says that this is a bad idea. */
export const splitterReach: ClipPlan = {
  loopSeconds: 0.24,
  keys: [
    [
      0,
      {
        leftFoot: [0.18, 0, -0.14, 0],
        rightFoot: [0.18, 0, 0.14, 0],
        hips: [-0.08, -0.32, -0.14],
        tilt: [0.32, 0.16, -0.12],
        chest: [0.24, 0.1, -0.1],
        leftArm: [
          [0.7, 0.35, 0.35],
          [-0.5, 0.7, 0.5],
        ],
        rightArm: [
          [0.63, -0.1, 0.77],
          [-0.23, 0.07, 0.97],
        ],
        crown: [-0.25, -0.3],
        expression: "STRAINED",
      },
    ],
    [
      0.12,
      {
        leftFoot: [0.18, 0, -0.14, 0],
        rightFoot: [0.18, 0, 0.14, 0],
        hips: [-0.092, -0.34, -0.14],
        tilt: [0.32, 0.16, -0.135],
        chest: [0.24, 0.1, -0.13],
        leftArm: [
          [0.72, 0.3, 0.4],
          [-0.55, 0.72, 0.42],
        ],
        rightArm: [
          [0.65, -0.12, 0.75],
          [-0.19, 0.08, 0.98],
        ],
        crown: [-0.16999999999999998, -0.36],
        expression: "STRAINED",
      },
    ],
  ],
};
