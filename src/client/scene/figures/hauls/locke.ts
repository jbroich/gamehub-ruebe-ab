import type { ClipPlan } from "../clip.ts";

/** Pulls with one hand, because the other one never lets go of the bag. */
export const lockeHaul: ClipPlan = {
  keys: [
    [
      0,
      {
        hips: [0, 0.01, 0],
        tilt: [0.02, 0, 0],
        chest: [-0.08, 0, 0],
        leftArm: [
          [0.85, -0.5, 0.2],
          [0.3, -0.85, 0.3],
        ],
        rightArm: [
          [0.88, 0.26, 0.39],
          [-0.34, 0.35, 0.87],
        ],
        leftFoot: [0.23, 0, 0.04, 0],
        rightFoot: [0.23, 0, -0.04, 0],
        crown: [0.03, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.1,
      {
        hips: [0, -0.13, -0.05],
        tilt: [0.14, 0, 0],
        chest: [0.12, 0, 0],
        leftArm: [
          [0.9, -0.35, -0.3],
          [0.5, -0.8, 0],
        ],
        rightArm: [
          [0.99, -0.13, 0.11],
          [-0.41, 0.16, 0.9],
        ],
        leftFoot: [0.23, 0, 0.04, 0],
        rightFoot: [0.23, 0, -0.04, 0],
        crown: [-0.2, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.2,
      {
        hips: [0, -0.146, -0.05],
        tilt: [0.14, 0, 0],
        chest: [0.12, 0, 0],
        leftArm: [
          [0.9, -0.35, -0.3],
          [0.5, -0.8, 0],
        ],
        rightArm: [
          [0.99, -0.13, 0.11],
          [-0.41, 0.16, 0.9],
        ],
        leftFoot: [0.23, 0, 0.04, 0],
        rightFoot: [0.23, 0, -0.04, 0],
        crown: [0.12, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.42,
      {
        hips: [0, 0.01, 0],
        tilt: [0.02, 0, 0],
        chest: [-0.08, 0, 0],
        leftArm: [
          [0.85, -0.5, 0.2],
          [0.3, -0.85, 0.3],
        ],
        rightArm: [
          [0.88, 0.26, 0.39],
          [-0.34, 0.35, 0.87],
        ],
        leftFoot: [0.23, 0, 0.04, 0],
        rightFoot: [0.23, 0, -0.04, 0],
        crown: [0.03, 0],
        expression: "STRAINED",
      },
    ],
  ],
};
