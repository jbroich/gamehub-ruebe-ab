import type { ClipPlan } from "../clip.ts";

/** Smiles into the camera that he hopes is somewhere. */
export const kolbenReach: ClipPlan = {
  loopSeconds: 0.36,
  keys: [
    [
      0,
      {
        leftFoot: [0.26, 0, -0.08, 0],
        rightFoot: [0.26, 0, 0.08, 0],
        hips: [-0.06, -0.16, -0.08],
        tilt: [0.28, 0.14, -0.08],
        chest: [0.16, 0.14, -0.06],
        leftArm: [
          [0.85, -0.45, 0.15],
          [-0.8, -0.25, 0.4],
        ],
        rightArm: [
          [-0.06, -0.24, 0.97],
          [-0.26, -0.21, 0.94],
        ],
        crown: [-0.1, -0.16],
        expression: "STRAINED",
      },
    ],
    [
      0.18,
      {
        leftFoot: [0.26, 0, -0.08, 0],
        rightFoot: [0.26, 0, 0.08, 0],
        hips: [-0.072, -0.18, -0.08],
        tilt: [0.28, 0.14, -0.095],
        chest: [0.16, 0.14, -0.09],
        leftArm: [
          [0.86, -0.42, 0.1],
          [-0.82, -0.2, 0.38],
        ],
        rightArm: [
          [-0.04, -0.24, 0.97],
          [-0.24, -0.21, 0.95],
        ],
        crown: [-0.020000000000000004, -0.22],
        expression: "STRAINED",
      },
    ],
  ],
};
