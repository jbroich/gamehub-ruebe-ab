import type { ClipPlan } from "../clip.ts";

/** Has to jump on it, or nothing happens. */
export const splitterHaul: ClipPlan = {
  keys: [
    [
      0,
      {
        hips: [0, 0, 0],
        tilt: [-0.04, 0, 0],
        chest: [-0.06, 0, 0],
        leftArm: [
          [0.75, -0.5, 0.3],
          [0.1, -0.35, 0.9],
        ],
        rightArm: [
          [0.97, 0.24, 0.08],
          [-0.28, 0.37, 0.88],
        ],
        leftFoot: [0.18, 0, 0.05, 0],
        rightFoot: [0.18, 0, -0.05, 0],
        crown: [0.175, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.1,
      {
        hips: [0, -0.62, -0.2],
        tilt: [0.34, 0, 0],
        chest: [0.24, 0, 0],
        leftArm: [
          [-0.52, -0.64, 0.57],
          [-0.88, 0.45, 0.14],
        ],
        rightArm: [
          [0.74, -0.52, -0.41],
          [-0.1, 0.7, 0.71],
        ],
        leftFoot: [0.18, 0, 0.05, 0],
        rightFoot: [0.18, 0, -0.05, 0],
        crown: [-1, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.2,
      {
        hips: [0, -0.694, -0.2],
        tilt: [0.34, 0, 0],
        chest: [0.24, 0, 0],
        leftArm: [
          [-0.52, -0.64, 0.57],
          [-0.88, 0.45, 0.14],
        ],
        rightArm: [
          [0.74, -0.52, -0.41],
          [-0.1, 0.7, 0.71],
        ],
        leftFoot: [0.18, 0, 0.05, 0],
        rightFoot: [0.18, 0, -0.05, 0],
        crown: [0.7, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.42,
      {
        hips: [0, 0, 0],
        tilt: [-0.04, 0, 0],
        chest: [-0.06, 0, 0],
        leftArm: [
          [0.75, -0.5, 0.3],
          [0.1, -0.35, 0.9],
        ],
        rightArm: [
          [0.97, 0.24, 0.08],
          [-0.28, 0.37, 0.88],
        ],
        leftFoot: [0.18, 0, 0.05, 0],
        rightFoot: [0.18, 0, -0.05, 0],
        crown: [0.175, 0],
        expression: "STRAINED",
      },
    ],
  ],
};
