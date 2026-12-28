import type { ClipPlan } from "../clip.ts";
import type { LimbPose } from "../pose.ts";

/** Both fists behind the brows, as far as such arms get. */
const drawnUp: LimbPose = [
  [0.5, 0.8, 0.25],
  [-0.35, 0.9, -0.1],
];
const rising: LimbPose = [
  [0.7, 0.1, 0.6],
  [-0.35, 0.75, 0.5],
];
const slammed: LimbPose = [
  [0.25, -0.5, 0.85],
  [-0.3, -0.75, 0.6],
];
const heavy: LimbPose = [
  [0.6, -0.75, 0.4],
  [-0.25, -0.75, 0.6],
];
const wide = {
  leftFoot: [0.54, 0, 0.1, 0],
  rightFoot: [0.54, 0, -0.06, 0],
} as const;

/** Breaks a crate with both fists. Whatever is in there comes out by itself. */
export const knarzRoll: ClipPlan = {
  keys: [
    [
      0,
      {
        ...wide,
        hips: [0, -0.08, 0],
        chest: [0.05, 0, 0],
        leftArm: heavy,
        rightArm: heavy,
        expression: "STRAINED",
      },
    ],
    [
      0.17,
      {
        ...wide,
        hips: [0, -0.12, 0],
        chest: [-0.02, 0, 0],
        leftArm: rising,
        rightArm: rising,
        expression: "STRAINED",
      },
    ],
    [
      0.36,
      {
        ...wide,
        hips: [0, 0.03, -0.1],
        tilt: [-0.14, 0, 0],
        chest: [-0.24, 0, 0],
        leftArm: drawnUp,
        rightArm: drawnUp,
        swell: -0.02,
        crown: [-0.6, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.46,
      {
        ...wide,
        hips: [0, -0.3, 0.16],
        tilt: [0.28, 0, 0],
        chest: [0.3, 0, 0],
        leftArm: slammed,
        rightArm: slammed,
        swell: 0.05,
        crown: [0.9, 0],
        expression: "TRIUMPHANT",
      },
    ],
    [
      0.6,
      {
        ...wide,
        hips: [0, -0.24, 0.12],
        tilt: [0.2, 0.03, 0],
        chest: [0.22, 0, 0],
        leftArm: slammed,
        rightArm: slammed,
        swell: 0.03,
        crown: [0.3, 0],
        expression: "TRIUMPHANT",
      },
    ],
    [
      1.05,
      {
        ...wide,
        hips: [0, -0.08, 0],
        tilt: [0.04, 0, 0],
        chest: [0.08, 0, 0],
        leftArm: heavy,
        rightArm: heavy,
        crown: [0.1, 0],
        expression: "CALM",
      },
    ],
  ],
};
