import type { ClipPlan } from "./clip.ts";
import type { LimbPose } from "./pose.ts";

// In front of an onion, all of them are the same.

const onTable: LimbPose = [
  [0.55, -0.62, 0.62],
  [-0.1, -0.42, 0.95],
];

/** Leans on the table and does not blink. Every muscle is busy with that. */
export const stareClip: ClipPlan = {
  loopSeconds: 0.9,
  keys: [
    [
      0,
      {
        hips: [0, -0.06, 0.02],
        tilt: [0.06, 0, 0.015],
        chest: [-0.03, 0, 0],
        leftArm: onTable,
        rightArm: onTable,
        leftFoot: [0.36, 0, 0.12, 0],
        rightFoot: [0.38, 0, -0.18, 0.2],
        crown: [0.08, 0.03],
        expression: "STRAINED",
      },
    ],
    [
      0.45,
      {
        hips: [0, -0.07, 0.03],
        tilt: [0.09, 0, -0.015],
        chest: [-0.01, 0, 0],
        leftArm: onTable,
        rightArm: onTable,
        leftFoot: [0.36, 0, 0.12, 0],
        rightFoot: [0.38, 0, -0.18, 0.2],
        crown: [0.02, -0.03],
        expression: "STRAINED",
      },
    ],
  ],
};

const rubbing: LimbPose = [
  [0.72, -0.12, 0.62],
  [-0.62, 0.72, 0.3],
];
const rubbingLower: LimbPose = [
  [0.72, -0.26, 0.6],
  [-0.6, 0.72, 0.36],
];

/** Both fists in the eyes, which helps nobody. */
export const weepClip: ClipPlan = {
  loopSeconds: 0.5,
  keys: [
    [
      0,
      {
        hips: [0.02, -0.1, -0.08],
        tilt: [-0.1, 0, 0.05],
        chest: [-0.12, 0.08, 0.05],
        leftArm: rubbing,
        rightArm: rubbingLower,
        leftFoot: [0.36, 0, 0.12, 0],
        rightFoot: [0.38, 0, -0.12, 0.15],
        crown: [-0.25, 0.15],
        expression: "SULKING",
      },
    ],
    [
      0.25,
      {
        hips: [-0.02, -0.14, -0.08],
        tilt: [-0.06, 0, -0.05],
        chest: [-0.06, -0.08, -0.05],
        leftArm: rubbingLower,
        rightArm: rubbing,
        leftFoot: [0.36, 0, 0.12, 0],
        rightFoot: [0.38, 0, -0.12, 0.15],
        crown: [0.2, -0.15],
        expression: "SULKING",
      },
    ],
  ],
};
