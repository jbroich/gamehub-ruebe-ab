import type { ClipPlan } from "../clip.ts";

/** Looks away and pretends that it is not his arm. */
export const baronReach: ClipPlan = {
  loopSeconds: 0.44,
  keys: [
    [
      0,
      {
        leftFoot: [0.2, 0, -0.08, 0],
        rightFoot: [0.2, 0, 0.08, 0],
        hips: [-0.06, -0.14, -0.08],
        tilt: [0.28, 0.12, -0.08],
        chest: [0.2, -0.02, -0.08],
        leftArm: [
          [0.6, -0.75, 0.1],
          [-0.5, 0.1, 0.85],
        ],
        rightArm: [
          [0.55, -0.45, 0.7],
          [-0.34, -0.28, 0.9],
        ],
        crown: [0.05, -0.1],
        coatTrail: 0.05,
        expression: "STRAINED",
      },
    ],
    [
      0.22,
      {
        leftFoot: [0.2, 0, -0.08, 0],
        rightFoot: [0.2, 0, 0.08, 0],
        hips: [-0.072, -0.16, -0.08],
        tilt: [0.28, 0.12, -0.095],
        chest: [0.2, -0.02, -0.11],
        leftArm: [
          [0.6, -0.72, 0.12],
          [-0.55, 0.16, 0.82],
        ],
        rightArm: [
          [0.57, -0.47, 0.68],
          [-0.31, -0.27, 0.91],
        ],
        crown: [0.13, -0.16],
        coatTrail: 0.05,
        expression: "STRAINED",
      },
    ],
  ],
};
