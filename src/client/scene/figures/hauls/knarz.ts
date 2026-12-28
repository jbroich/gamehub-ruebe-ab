import type { ClipPlan } from "../clip.ts";

/** One arm is enough. The other one is only there to look dangerous. */
export const knarzHaul: ClipPlan = {
  keys: [
    [
      0,
      {
        hips: [0, 0, 0.02],
        tilt: [0.02, 0, 0],
        chest: [-0.1, 0, 0],
        leftArm: [
          [0.8, -0.45, 0.35],
          [-0.2, -0.6, 0.75],
        ],
        rightArm: [
          [0.89, 0.15, 0.44],
          [-0.56, 0.14, 0.81],
        ],
        swell: -0.02,
        leftFoot: [0.42, 0, 0.06, 0],
        rightFoot: [0.42, 0, -0.06, 0],
        crown: [0.075, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.1,
      {
        hips: [0, -0.2, -0.06],
        tilt: [0.1, 0, 0],
        chest: [0.1, 0, 0],
        leftArm: [
          [0.85, -0.3, -0.45],
          [-0.1, -0.55, 0.8],
        ],
        rightArm: [
          [0.94, 0.09, 0.32],
          [-0.68, 0.02, 0.73],
        ],
        swell: 0.06,
        leftFoot: [0.42, 0, 0.06, 0],
        rightFoot: [0.42, 0, -0.06, 0],
        crown: [-0.6, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.2,
      {
        hips: [0, -0.224, -0.06],
        tilt: [0.1, 0, 0],
        chest: [0.1, 0, 0],
        leftArm: [
          [0.85, -0.3, -0.45],
          [-0.1, -0.55, 0.8],
        ],
        rightArm: [
          [0.94, 0.09, 0.32],
          [-0.68, 0.02, 0.73],
        ],
        swell: 0.06,
        leftFoot: [0.42, 0, 0.06, 0],
        rightFoot: [0.42, 0, -0.06, 0],
        crown: [0.3, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.42,
      {
        hips: [0, 0, 0.02],
        tilt: [0.02, 0, 0],
        chest: [-0.1, 0, 0],
        leftArm: [
          [0.8, -0.45, 0.35],
          [-0.2, -0.6, 0.75],
        ],
        rightArm: [
          [0.89, 0.15, 0.44],
          [-0.56, 0.14, 0.81],
        ],
        swell: -0.02,
        leftFoot: [0.42, 0, 0.06, 0],
        rightFoot: [0.42, 0, -0.06, 0],
        crown: [0.075, 0],
        expression: "STRAINED",
      },
    ],
  ],
};
