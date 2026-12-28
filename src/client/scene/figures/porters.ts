import type { ClipPlan } from "./clip.ts";
import type { LimbPose } from "./pose.ts";

// What several of them do with something that is too heavy for one.

/** The rope runs over the right shoulder, and both fists hold on to it. */
const upperFist: LimbPose = [
  [0.42, -0.62, 0.66],
  [-0.42, 0.72, 0.55],
];
const lowerFist: LimbPose = [
  [0.34, -0.72, 0.6],
  [-0.62, 0.34, 0.7],
];

/** Only the upper half counts. The legs go on walking. */
export const heaveClip: ClipPlan = {
  loopSeconds: 1.1,
  keys: [
    [
      0,
      {
        hips: [0, -0.07, 0.02],
        tilt: [0.2, 0, 0.02],
        chest: [0.06, 0, 0],
        leftArm: lowerFist,
        rightArm: upperFist,
        crown: [0.06, 0.04],
        expression: "STRAINED",
      },
    ],
    [
      0.55,
      {
        hips: [0, -0.11, 0.05],
        tilt: [0.27, 0, -0.02],
        chest: [0.03, 0, 0],
        leftArm: lowerFist,
        rightArm: upperFist,
        crown: [0, -0.04],
        expression: "STRAINED",
      },
    ],
  ],
};

const fistOnHip: LimbPose = [
  [0.85, -0.5, -0.2],
  [-0.8, -0.35, 0.3],
];

/** With the whole arm, so that nobody can say they did not mean it. */
export const accuseClip: ClipPlan = {
  loopSeconds: 0.7,
  keys: [
    [
      0,
      {
        hips: [0, -0.04, 0.05],
        tilt: [0.1, 0, 0],
        chest: [0.02, 0.1, 0],
        leftArm: fistOnHip,
        rightArm: [
          [0.16, 0.06, 1],
          [-0.04, 0.1, 1],
        ],
        rightFoot: [0.32, 0, 0.26, 0],
        crown: [0.06, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.35,
      {
        hips: [0, -0.06, 0.08],
        tilt: [0.14, 0, 0],
        chest: [0.04, 0.14, 0],
        leftArm: fistOnHip,
        rightArm: [
          [0.14, 0.12, 1],
          [-0.04, 0.02, 1],
        ],
        rightFoot: [0.32, 0, 0.26, 0],
        crown: [-0.04, 0],
        expression: "STRAINED",
      },
    ],
  ],
};

/** Next to whatever lies on the head, however wide that head is. */
const hoisting: LimbPose = [
  [0.72, 0.62, 0.1],
  [-0.12, 0.99, 0.05],
];

/** Something large above the head, held with both hands. The legs still walk. */
export const hoistClip: ClipPlan = {
  loopSeconds: 0.9,
  keys: [
    [
      0,
      {
        hips: [0, -0.03, 0],
        tilt: [-0.03, 0, 0.025],
        leftArm: hoisting,
        rightArm: hoisting,
        hasOpenHands: true,
      },
    ],
    [
      0.45,
      {
        hips: [0, -0.06, 0],
        tilt: [-0.03, 0, -0.025],
        leftArm: hoisting,
        rightArm: hoisting,
        hasOpenHands: true,
      },
    ],
  ],
};
