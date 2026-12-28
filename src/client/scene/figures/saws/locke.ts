import type { ClipPlan } from "../clip.ts";

/** Has cut up larger ones than that, with a kitchen knife. */
export const lockeSaw: ClipPlan = {
  keys: [
    [
      0,
      {
        hips: [0, -0.05, -0.14],
        tilt: [-0.08, 0, 0],
        chest: [-0.06, 0, 0],
        leftArm: [
          [-0.2, -0.12, 0.97],
          [-0.47, 0.1, 0.88],
        ],
        rightArm: [
          [-0.26, 0.12, 0.96],
          [-0.41, 0.23, 0.88],
        ],
        leftFoot: [0.2, 0, 0.16, 0],
        rightFoot: [0.2, 0, -0.16, 0],
        crown: [-0.12, 0],
        expression: "STRAINED",
      },
    ],
    [
      1,
      {
        hips: [0, -0.1, 0.16],
        tilt: [0.42, 0, 0],
        chest: [0.22, 0, 0],
        leftArm: [
          [-0.23, 0.74, 0.63],
          [-0.39, 0.77, 0.5],
        ],
        rightArm: [
          [-0.21, 0.84, 0.5],
          [-0.37, 0.85, 0.38],
        ],
        leftFoot: [0.2, 0, 0.16, 0],
        rightFoot: [0.2, 0, -0.16, 0],
        crown: [0.14, 0],
        expression: "STRAINED",
      },
    ],
  ],
};
