import type { ClipPlan } from "../clip.ts";

/** Counts every pull. For his arms, not for the team. */
export const kolbenSaw: ClipPlan = {
  keys: [
    [
      0,
      {
        hips: [0, -0.2, -0.22],
        tilt: [-0.14, 0, 0],
        chest: [-0.08, 0, 0],
        leftArm: [
          [-0.06, -0.58, 0.81],
          [-0.41, -0.3, 0.86],
        ],
        rightArm: [
          [-0.14, -0.39, 0.91],
          [-0.49, -0.08, 0.87],
        ],
        leftFoot: [0.22, 0, 0.26, 0],
        rightFoot: [0.22, 0, -0.26, 0],
        crown: [-0.35, 0],
        expression: "STRAINED",
      },
    ],
    [
      1,
      {
        hips: [0, -0.2, 0.1],
        tilt: [0.42, 0, 0],
        chest: [0.2, 0, 0],
        leftArm: [
          [0.18, 0.12, 0.98],
          [-0.58, 0.58, 0.56],
        ],
        rightArm: [
          [0.04, 0.39, 0.92],
          [-0.62, 0.68, 0.39],
        ],
        leftFoot: [0.22, 0, 0.26, 0],
        rightFoot: [0.22, 0, -0.26, 0],
        crown: [0.4, 0],
        expression: "STRAINED",
      },
    ],
  ],
};
