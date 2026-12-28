import type { GaitPlan } from "../gait.ts";

/** A boulder on tiptoe: spreads his arms and trusts none of his steps. */
export const knarzSneak: GaitPlan = {
  speed: 3.1,
  stride: 1.53,
  contact: 0.55,
  reach: 0.36,
  heelStrike: -0.33,
  pushOff: 0.7,
  lift: 0.26,
  kick: 0,
  width: 0.36,
  toesOut: 0.12,
  kneeOut: 0.55,
  crouch: 0.01,
  bounce: -0.04,
  stomp: 0.1,
  sway: 0.1,
  roll: 0.16,
  hipTwist: 0.12,
  chestTwist: 0.06,
  lean: 0.2,
  chestLean: 0.08,
  nod: 0.02,
  squash: 0.015,
  armJerk: 0,
  armDelay: 0.02,
  fistTurn: 0,
  crownTrail: 0.1,
  crownWhip: 0.16,
  coatTrail: 0,
  leftArm: {
    front: [
      [0.95, 0.1, 0.3],
      [0.55, 0.55, 0.55],
    ],
    back: [
      [0.95, -0.1, 0.2],
      [0.6, 0.2, 0.75],
    ],
  },
  rightArm: {
    front: [
      [0.95, 0.1, 0.3],
      [0.55, 0.55, 0.55],
    ],
    back: [
      [0.95, -0.1, 0.2],
      [0.6, 0.2, 0.75],
    ],
  },
};
