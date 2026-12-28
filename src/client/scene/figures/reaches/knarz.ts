import type { ClipPlan } from "../clip.ts";

/** Sticks it in up to the elbow and dares the thing to touch him. */
export const knarzReach: ClipPlan = {
  loopSeconds: 0.5,
  keys: [
    [
      0,
      {
        leftFoot: [0.44, 0, -0.06, 0],
        rightFoot: [0.44, 0, 0.06, 0],
        hips: [-0.04, -0.03, 0.05],
        tilt: [0.1, 0.1, -0.05],
        chest: [0.1, 0.12, -0.04],
        leftArm: [
          [0.85, -0.55, 0.1],
          [-0.15, -0.7, 0.7],
        ],
        rightArm: [
          [-0.01, -0.14, 0.99],
          [-0.57, -0.11, 0.82],
        ],
        crown: [0.1, -0.1],
        expression: "STRAINED",
      },
    ],
    [
      0.25,
      {
        leftFoot: [0.44, 0, -0.06, 0],
        rightFoot: [0.44, 0, 0.06, 0],
        hips: [-0.052000000000000005, -0.05, 0.05],
        tilt: [0.1, 0.1, -0.065],
        chest: [0.1, 0.12, -0.07],
        leftArm: [
          [0.85, -0.5, 0.05],
          [-0.15, -0.6, 0.8],
        ],
        rightArm: [
          [0.06, -0.16, 0.98],
          [-0.56, -0.1, 0.82],
        ],
        crown: [0.18, -0.16],
        expression: "STRAINED",
      },
    ],
  ],
};
