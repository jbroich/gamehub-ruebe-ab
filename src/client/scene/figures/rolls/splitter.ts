import type { ClipPlan } from "../clip.ts";
import type { LimbPose } from "../pose.ts";

const dropping: LimbPose = [
  [0.45, -0.55, 0.7],
  [0, -0.35, 0.95],
];
const balancing: LimbPose = [
  [0.95, 0.1, 0.1],
  [0.8, 0.3, 0.3],
];
const thrownForward: LimbPose = [
  [0.7, 0.05, 0.7],
  [0.3, 0.3, 0.9],
];
const thrownBack: LimbPose = [
  [0.85, 0.15, -0.5],
  [0.65, 0.7, 0],
];
const dangling: LimbPose = [
  [0.55, -0.85, 0.1],
  [0.1, -0.95, 0.3],
];

/** Drops them, takes a swing, and kicks them out of the picture. */
export const splitterRoll: ClipPlan = {
  keys: [
    [
      0,
      {
        hips: [0, -0.04, 0],
        chest: [0.12, 0, 0],
        leftArm: dropping,
        rightArm: dropping,
        crown: [0.3, 0],
        hasOpenHands: true,
        expression: "CALM",
      },
    ],
    [
      0.16,
      {
        hips: [0, -0.08, 0],
        chest: [0.14, 0, 0],
        leftArm: dropping,
        rightArm: dropping,
        crown: [0.5, 0],
        hasOpenHands: true,
        expression: "CALM",
      },
    ],
    [
      0.36,
      {
        hips: [-0.06, -0.08, -0.06],
        tilt: [0.16, 0.2, -0.05],
        chest: [-0.05, 0.3, 0],
        leftArm: thrownForward,
        rightArm: thrownBack,
        leftFoot: [0.3, 0, 0.12, 0],
        rightFoot: [0.3, 0.38, -0.6, 1],
        crown: [0.7, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.47,
      {
        hips: [-0.05, -0.04, 0.06],
        tilt: [-0.16, -0.15, -0.04],
        chest: [0.1, -0.2, 0],
        leftArm: thrownBack,
        rightArm: thrownForward,
        leftFoot: [0.3, 0, 0.1, 0],
        rightFoot: [0.2, 0.28, 0.72, -0.35],
        crown: [-0.6, 0],
        expression: "TRIUMPHANT",
      },
    ],
    [
      0.58,
      {
        hips: [-0.05, 0, 0.04],
        tilt: [-0.32, -0.2, -0.04],
        chest: [-0.08, -0.25, 0],
        leftArm: thrownBack,
        rightArm: balancing,
        leftFoot: [0.3, 0.02, 0.08, 0.25],
        rightFoot: [0.2, 1.05, 0.85, -0.5],
        crown: [-1, 0],
        expression: "TRIUMPHANT",
      },
    ],
    [
      0.8,
      {
        hips: [-0.02, -0.06, 0],
        tilt: [-0.1, -0.05, 0.03],
        chest: [-0.1, -0.05, 0],
        leftArm: balancing,
        rightArm: balancing,
        leftFoot: [0.34, 0, 0.06, 0],
        rightFoot: [0.36, 0.22, 0.25, 0.2],
        crown: [-0.4, 0],
        expression: "TRIUMPHANT",
      },
    ],
    [
      1.05,
      {
        hips: [0, -0.14, 0],
        tilt: [0.05, 0, 0],
        chest: [0.14, 0.05, 0],
        leftArm: dangling,
        rightArm: dangling,
        leftFoot: [0.4, 0, 0.08, 0],
        rightFoot: [0.42, 0, -0.04, 0],
        crown: [0.7, 0],
        expression: "CALM",
      },
    ],
  ],
};
