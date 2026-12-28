import type { ClipPlan } from "./clip.ts";

/**
 * What a current does to somebody. It asks nobody about their temperament, so
 * this is the only movement that all of them share: stiff limbs, spread fingers
 * and a body that jerks from one side to the other.
 */
export const shockClip: ClipPlan = {
  loopSeconds: 0.4,
  keys: [
    [
      0,
      {
        hips: [0.03, 0.02, 0],
        tilt: [-0.1, 0, 0.08],
        chest: [-0.14, 0.06, 0.08],
        leftArm: [
          [0.95, 0.3, 0.15],
          [0.35, 0.95, 0.1],
        ],
        rightArm: [
          [0.95, -0.1, 0.15],
          [0.75, -0.65, 0.25],
        ],
        leftFoot: [0.52, 0, 0.04, 0],
        rightFoot: [0.46, 0.05, 0, 0.35],
        crown: [-0.35, -0.2],
        hasOpenHands: true,
        expression: "HIT",
      },
    ],
    [
      0.2,
      {
        hips: [-0.03, 0.02, 0],
        tilt: [-0.1, 0, -0.08],
        chest: [-0.14, -0.06, -0.08],
        leftArm: [
          [0.95, 0.2, 0.15],
          [0.45, 0.88, 0.12],
        ],
        rightArm: [
          [0.95, -0.2, 0.15],
          [0.8, -0.55, 0.25],
        ],
        leftFoot: [0.46, 0.05, 0, 0.35],
        rightFoot: [0.52, 0, 0.04, 0],
        crown: [-0.35, 0.2],
        hasOpenHands: true,
        expression: "HIT",
      },
    ],
  ],
};
