import type { ClipPlan } from "../clip.ts";

/** Bites his teeth together. Letting go first is worse than a cut. */
export const zunderReach: ClipPlan = {
  loopSeconds: 0.3,
  keys: [
    [
      0,
      {
        leftFoot: [0.26, 0, -0.12, 0],
        rightFoot: [0.26, 0, 0.12, 0],
        hips: [-0.05, -0.3, -0.12],
        tilt: [0.36, 0.14, -0.06],
        chest: [0.24, 0.16, -0.05],
        leftArm: [
          [0.7, -0.45, 0.3],
          [-0.1, 0.85, 0.5],
        ],
        rightArm: [
          [0.41, -0.28, 0.87],
          [-0.57, -0.15, 0.81],
        ],
        crown: [0.1, -0.12],
        expression: "STRAINED",
      },
    ],
    [
      0.15,
      {
        leftFoot: [0.26, 0, -0.12, 0],
        rightFoot: [0.26, 0, 0.12, 0],
        hips: [-0.062, -0.32, -0.12],
        tilt: [0.36, 0.14, -0.075],
        chest: [0.24, 0.16, -0.08],
        leftArm: [
          [0.72, -0.38, 0.3],
          [-0.1, 0.9, 0.42],
        ],
        rightArm: [
          [0.46, -0.29, 0.84],
          [-0.55, -0.13, 0.83],
        ],
        crown: [0.18, -0.18],
        expression: "STRAINED",
      },
    ],
  ],
};
