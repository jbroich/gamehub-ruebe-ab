import type { ClipPlan } from "../clip.ts";
import type { LimbPose } from "../pose.ts";

const drawnBack: LimbPose = [
  [0.8, -0.5, -0.6],
  [0.1, -0.1, 1],
];
/** Out of the way of what comes next. */
const spreadBack: LimbPose = [
  [0.85, -0.3, -0.65],
  [0.6, -0.4, -0.6],
];
const hanging: LimbPose = [
  [0.6, -0.8, 0.1],
  [0.1, -0.9, 0.4],
];
/** The back of a hand across the mouth. */
const wiping: LimbPose = [
  [0.5, 0, 0.8],
  [-0.75, 0.6, 0.1],
];
const wide = {
  leftFoot: [0.42, 0, 0.14, 0],
  rightFoot: [0.42, 0, -0.12, 0.1],
} as const;

/** Takes a deep breath, and spits the dice out along with everything else. */
export const zunderRoll: ClipPlan = {
  keys: [
    [
      0,
      {
        ...wide,
        hips: [0, -0.05, 0],
        chest: [0.1, 0, 0],
        leftArm: hanging,
        rightArm: hanging,
        expression: "STRAINED",
      },
    ],
    [
      0.36,
      {
        ...wide,
        hips: [0, 0.03, -0.12],
        tilt: [-0.16, 0, 0],
        chest: [-0.34, 0, 0],
        leftArm: drawnBack,
        rightArm: drawnBack,
        swell: 0.05,
        crown: [-0.6, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.47,
      {
        ...wide,
        hips: [0, -0.14, 0.12],
        tilt: [0.16, 0, 0],
        chest: [0.2, 0.06, 0],
        leftArm: spreadBack,
        rightArm: spreadBack,
        swell: -0.03,
        crown: [0.9, 0],
        expression: "TRIUMPHANT",
      },
    ],
    [
      0.78,
      {
        ...wide,
        hips: [0, -0.15, 0.12],
        tilt: [0.16, 0, 0],
        chest: [0.16, -0.08, 0],
        leftArm: spreadBack,
        rightArm: spreadBack,
        swell: -0.03,
        crown: [0.5, 0],
        expression: "TRIUMPHANT",
      },
    ],
    [
      1.02,
      {
        ...wide,
        hips: [0, -0.06, 0],
        chest: [0.02, 0.12, 0],
        leftArm: hanging,
        rightArm: wiping,
        crown: [-0.1, 0],
        expression: "CALM",
      },
    ],
    [
      1.2,
      {
        ...wide,
        hips: [0, -0.06, 0],
        chest: [0.02, -0.06, 0],
        leftArm: hanging,
        rightArm: wiping,
        expression: "CALM",
      },
    ],
  ],
};
