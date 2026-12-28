import type { GaitPlan } from "../gait.ts";

/** Lifts his long legs like a stork and lets his hands dangle. */
export const splitterSneak: GaitPlan = {
  speed: 3.1,
  stride: 2.2,
  contact: 0.55,
  reach: 0.62,
  heelStrike: -0.5,
  pushOff: 0.75,
  lift: 0.48,
  kick: 0.08,
  width: 0.14,
  toesOut: 0.12,
  kneeOut: 0.3,
  crouch: 0.14,
  bounce: -0.07,
  stomp: 0.15,
  sway: 0.05,
  roll: 0.08,
  hipTwist: 0.16,
  chestTwist: 0.08,
  lean: 0.28,
  chestLean: 0.26,
  nod: 0.06,
  squash: 0,
  armJerk: 0.1,
  armDelay: 0.02,
  fistTurn: 0,
  crownTrail: 0.15,
  crownWhip: 0.35,
  coatTrail: 0,
  leftArm: {
    front: [
      [0.4, 0.05, 0.9],
      [-0.1, -0.55, 0.8],
    ],
    back: [
      [0.45, -0.35, 0.8],
      [-0.05, -0.85, 0.5],
    ],
  },
  rightArm: {
    front: [
      [0.4, 0.05, 0.9],
      [-0.1, -0.55, 0.8],
    ],
    back: [
      [0.45, -0.35, 0.8],
      [-0.05, -0.85, 0.5],
    ],
  },
};
