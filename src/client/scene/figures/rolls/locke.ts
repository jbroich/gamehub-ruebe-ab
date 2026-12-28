import type { ClipPlan } from "../clip.ts";
import type { LimbPose } from "../pose.ts";

const carrying: LimbPose = [
  [0.8, -0.55, 0.2],
  [0.2, -0.7, 0.5],
];
/** Far from the apron, and high enough for whatever comes out. */
const emptying: LimbPose = [
  [0.45, 0.05, 0.85],
  [0, 0.25, 0.95],
];
const shaking: LimbPose = [
  [0.45, 0.25, 0.85],
  [0, 0.5, 0.85],
];
/** Below the bag, to beat the last bits out of it. */
const beating: LimbPose = [
  [0.4, 0.1, 0.9],
  [-0.45, 0.45, 0.75],
];
const beatingBack: LimbPose = [
  [0.7, -0.05, 0.7],
  [0, 0.7, 0.7],
];
const onHip: LimbPose = [
  [0.85, -0.7, -0.15],
  [-0.75, -0.55, 0.35],
];
const planted = {
  leftFoot: [0.34, 0, 0.08, 0],
  rightFoot: [0.34, 0, -0.06, 0],
} as const;
const upsideDown = Math.PI;

/** Turns her handbag upside down. They must be in there somewhere. */
export const lockeRoll: ClipPlan = {
  keys: [
    [
      0,
      {
        ...planted,
        chest: [0.04, 0, 0],
        leftArm: carrying,
        rightArm: onHip,
        pendulum: [0, 0],
        expression: "CALM",
      },
    ],
    [
      0.14,
      {
        ...planted,
        hips: [0, -0.07, 0],
        chest: [0.1, -0.12, 0],
        leftArm: carrying,
        rightArm: onHip,
        pendulum: [-0.6, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.38,
      {
        ...planted,
        hips: [0, 0, 0.02],
        chest: [-0.08, 0.1, 0],
        leftArm: shaking,
        rightArm: beatingBack,
        crown: [-0.2, 0],
        pendulum: [upsideDown, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.48,
      {
        ...planted,
        hips: [0, -0.07, 0.04],
        chest: [0.1, 0.1, 0],
        leftArm: emptying,
        rightArm: beating,
        crown: [0.3, 0],
        pendulum: [upsideDown + 0.25, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.6,
      {
        ...planted,
        hips: [0, 0, 0.03],
        chest: [-0.04, 0.1, 0],
        leftArm: shaking,
        rightArm: beatingBack,
        crown: [-0.2, 0],
        pendulum: [upsideDown - 0.2, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.7,
      {
        ...planted,
        hips: [0, -0.07, 0.04],
        chest: [0.1, 0.1, 0],
        leftArm: emptying,
        rightArm: beating,
        crown: [0.3, 0],
        pendulum: [upsideDown + 0.25, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.88,
      {
        ...planted,
        hips: [0, 0, 0],
        chest: [0, 0.05, 0],
        leftArm: shaking,
        rightArm: onHip,
        pendulum: [upsideDown, 0],
        expression: "CALM",
      },
    ],
    [
      1.15,
      {
        ...planted,
        chest: [0.02, 0, 0],
        leftArm: carrying,
        rightArm: onHip,
        pendulum: [0.3, 0],
        expression: "CALM",
      },
    ],
  ],
};
