import type { ClipPlan } from "./clip.ts";

/**
 * One hand feels its way, the other one is behind the ear. Whoever listens this
 * hard has forgotten who they are, so all of them do it the same way.
 */
export const listenClip: ClipPlan = {
  loopSeconds: 1.4,
  keys: [
    [
      0,
      {
        hips: [0, -0.05, 0.05],
        tilt: [0.1, 0, 0.02],
        chest: [0.16, 0.1, 0.05],
        leftArm: [
          [0.35, -0.25, 0.85],
          [-0.1, 0.12, 1],
        ],
        rightArm: [
          [0.85, 0.12, 0.35],
          [-0.45, 0.9, 0.1],
        ],
        leftFoot: [0.34, 0, 0.24, 0],
        rightFoot: [0.4, 0, -0.12, 0],
        crown: [0.12, 0.06],
        hasOpenHands: true,
        expression: "STRAINED",
      },
    ],
    [
      0.7,
      {
        hips: [0.02, -0.07, 0.07],
        tilt: [0.12, 0, 0.03],
        chest: [0.19, 0.06, 0.08],
        leftArm: [
          [0.28, -0.18, 0.9],
          [-0.02, 0.24, 1],
        ],
        rightArm: [
          [0.85, 0.16, 0.32],
          [-0.42, 0.92, 0.1],
        ],
        leftFoot: [0.34, 0, 0.24, 0],
        rightFoot: [0.4, 0, -0.12, 0],
        crown: [0.16, 0.1],
        hasOpenHands: true,
        expression: "STRAINED",
      },
    ],
  ],
};
