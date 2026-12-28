import type { ClipPlan } from "../clip.ts";
import type { LimbPose } from "../pose.ts";

const hanging: LimbPose = [
  [0.6, -0.8, 0.15],
  [0.15, -0.9, 0.4],
];
const inDisbelief: LimbPose = [
  [0.75, -0.6, 0.35],
  [0.75, 0.1, 0.65],
];
const apart = {
  leftFoot: [0.38, 0, 0.1, 0],
  rightFoot: [0.38, 0, -0.06, 0],
} as const;

/**
 * The same number twice: one die, the other die, and nobody to complain to. All
 * of them share it, because all of them get the same non-choice.
 */
export const doubleTake: ClipPlan = {
  keys: [
    [
      0,
      {
        ...apart,
        hips: [0, -0.06, 0],
        chest: [0.2, 0, 0],
        leftArm: hanging,
        rightArm: hanging,
        crown: [0.4, 0],
        expression: "CALM",
      },
    ],
    [
      0.16,
      {
        ...apart,
        hips: [-0.05, -0.1, 0.04],
        tilt: [0.08, -0.15, -0.05],
        chest: [0.24, -0.3, -0.08],
        leftArm: hanging,
        rightArm: hanging,
        crown: [0.5, -0.4],
        expression: "CALM",
      },
    ],
    [
      0.42,
      {
        ...apart,
        hips: [0.05, -0.1, 0.04],
        tilt: [0.08, 0.15, 0.05],
        chest: [0.24, 0.3, 0.08],
        leftArm: hanging,
        rightArm: hanging,
        crown: [0.5, 0.4],
        expression: "CALM",
      },
    ],
    [
      0.6,
      {
        ...apart,
        hips: [-0.04, -0.1, 0.04],
        tilt: [0.08, -0.12, -0.04],
        chest: [0.24, -0.25, -0.06],
        leftArm: hanging,
        rightArm: hanging,
        crown: [0.5, -0.4],
        expression: "HIT",
      },
    ],
    [
      0.82,
      {
        ...apart,
        hips: [0, 0.01, -0.04],
        tilt: [-0.08, 0, 0],
        chest: [-0.14, 0, 0],
        leftArm: inDisbelief,
        rightArm: inDisbelief,
        crown: [-0.6, 0],
        hasOpenHands: true,
        expression: "HIT",
      },
    ],
    [
      1.4,
      {
        ...apart,
        hips: [0, -0.04, 0],
        chest: [-0.04, 0, 0.04],
        leftArm: inDisbelief,
        rightArm: inDisbelief,
        crown: [0.1, 0.2],
        hasOpenHands: true,
        expression: "HIT",
      },
    ],
  ],
};
