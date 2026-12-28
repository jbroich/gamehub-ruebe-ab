import type { ClipPlan } from "./clip.ts";
import type { LimbPose } from "./pose.ts";

/** Up along the head, with the palms below something that lies on top of it. */
const lifting: LimbPose = [
  [0.75, 0.62, 0.12],
  [-0.22, 0.95, 0.06],
];

/**
 * Something heavy on the head, held with both hands. Shared by all of them,
 * because a tower leaves nobody any room for a style of their own. The legs
 * walk as always.
 */
export const balanceClip: ClipPlan = {
  loopSeconds: 1.1,
  keys: [
    [
      0,
      {
        hips: [0.02, -0.05, 0],
        tilt: [0.03, 0, 0.03],
        chest: [-0.02, 0, -0.04],
        leftArm: lifting,
        rightArm: lifting,
        crown: [0, 0],
        hasOpenHands: true,
        wrists: [-0.5, 0],
        expression: "STRAINED",
      },
    ],
    [
      0.55,
      {
        hips: [-0.02, -0.07, 0],
        tilt: [0.03, 0, -0.03],
        chest: [-0.02, 0, 0.04],
        leftArm: lifting,
        rightArm: lifting,
        crown: [0, 0],
        hasOpenHands: true,
        wrists: [-0.5, 0],
        expression: "STRAINED",
      },
    ],
  ],
};
