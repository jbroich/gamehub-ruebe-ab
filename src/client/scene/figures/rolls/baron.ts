import type { ClipPlan } from "../clip.ts";
import type { LimbPose } from "../pose.ts";

const onLapel: LimbPose = [
  [0.75, -0.65, -0.05],
  [-0.75, -0.45, 0.5],
];
/** A sleeve that is longer than it has to be. */
const shaken: LimbPose = [
  [0.75, -0.6, 0.25],
  [0.35, -0.8, 0.5],
];
const offered: LimbPose = [
  [0.7, -0.55, 0.45],
  [0.4, 0.15, 0.9],
];
const flicked: LimbPose = [
  [0.75, 0.3, 0.4],
  [0.3, 0.85, -0.55],
];
const dusting: LimbPose = [
  [0.75, -0.3, 0.45],
  [-0.65, 0.65, 0.15],
];
const narrow = {
  leftFoot: [0.26, 0, 0.1, 0],
  rightFoot: [0.3, 0, -0.08, 0],
} as const;

/** Turns away, because he already knows how the dice will fall. */
export const baronRoll: ClipPlan = {
  keys: [
    [
      0,
      {
        ...narrow,
        chest: [-0.04, 0, 0],
        leftArm: shaken,
        rightArm: onLapel,
        expression: "CALM",
      },
    ],
    [
      0.14,
      {
        ...narrow,
        hips: [0, -0.04, 0],
        chest: [0.1, 0, -0.05],
        leftArm: shaken,
        rightArm: onLapel,
        coatTrail: 0.2,
        expression: "CALM",
      },
    ],
    [
      0.3,
      {
        ...narrow,
        hips: [0, -0.05, 0],
        chest: [0.06, 0.1, 0],
        leftArm: offered,
        rightArm: onLapel,
        crown: [0.15, 0],
        hasOpenHands: true,
        expression: "CALM",
      },
    ],
    [
      0.4,
      {
        ...narrow,
        hips: [0, -0.08, 0],
        chest: [0.1, 0.12, 0],
        leftArm: offered,
        rightArm: onLapel,
        crown: [0.2, 0],
        hasOpenHands: true,
        expression: "CALM",
      },
    ],
    [
      0.52,
      {
        ...narrow,
        hips: [0, 0.02, 0],
        tilt: [-0.08, 0, 0],
        chest: [-0.14, -0.2, -0.04],
        leftArm: flicked,
        rightArm: onLapel,
        crown: [-0.25, 0],
        coatTrail: 0.9,
        hasOpenHands: true,
        expression: "CALM",
      },
    ],
    [
      0.85,
      {
        ...narrow,
        chest: [-0.08, -0.05, 0],
        leftArm: dusting,
        rightArm: onLapel,
        coatTrail: 0.4,
        expression: "CALM",
      },
    ],
    [
      1.15,
      {
        ...narrow,
        hips: [0, -0.02, 0],
        chest: [-0.08, 0.05, 0],
        leftArm: dusting,
        rightArm: onLapel,
        coatTrail: 0.1,
        expression: "TRIUMPHANT",
      },
    ],
  ],
};
