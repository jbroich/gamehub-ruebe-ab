import type { ClipPlan } from "./clip.ts";
import type { LimbPose } from "./pose.ts";

const reaching: LimbPose = [
  [0.75, 0.25, 0.55],
  [0.1, 0.35, 0.95],
];
const pressing: LimbPose = [
  [0.95, -0.15, -0.05],
  [0.7, -0.35, 0.6],
];

/**
 * In something nobody can stand in. Like a shock, it asks nobody about their
 * temperament: whoever cannot swim beats the surface with both arms, one after
 * the other, and keeps the chin up.
 */
export const paddleClip: ClipPlan = {
  loopSeconds: 0.7,
  keys: [
    [
      0,
      {
        hips: [0.03, 0.03, 0],
        tilt: [0.16, 0.12, 0.07],
        chest: [-0.05, 0.14, 0.05],
        leftArm: reaching,
        rightArm: pressing,
        leftFoot: [0.42, 0.25, 0.3, 0.5],
        rightFoot: [0.42, 0.05, -0.3, 0.7],
        crown: [-0.2, 0.12],
        hasOpenHands: true,
        wrists: [-0.2, -3],
        looseFeet: 1,
        expression: "STRAINED",
      },
    ],
    [
      0.35,
      {
        hips: [-0.03, 0.03, 0],
        tilt: [0.16, -0.12, -0.07],
        chest: [-0.05, -0.14, -0.05],
        leftArm: pressing,
        rightArm: reaching,
        leftFoot: [0.42, 0.05, -0.3, 0.7],
        rightFoot: [0.42, 0.25, 0.3, 0.5],
        crown: [-0.2, -0.12],
        hasOpenHands: true,
        wrists: [-0.2, -3],
        looseFeet: 1,
        expression: "STRAINED",
      },
    ],
  ],
};
