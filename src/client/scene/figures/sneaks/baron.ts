import type { GaitPlan } from "../gait.ts";

/**
 * A boss does not sneak. He takes long, silent strides and holds his coat
 * shut.
 */
export const baronSneak: GaitPlan = {
  speed: 3.1,
  stride: 1.5,
  contact: 0.51,
  reach: 0.5,
  heelStrike: -0.35,
  pushOff: 0.6,
  lift: 0.24,
  kick: 0,
  width: 0.14,
  toesOut: 0.16,
  kneeOut: 0.25,
  crouch: 0.14,
  bounce: -0.03,
  stomp: 0,
  sway: 0.03,
  roll: 0.04,
  hipTwist: 0.12,
  chestTwist: -0.04,
  lean: 0.22,
  chestLean: 0.06,
  nod: 0.02,
  squash: 0,
  armJerk: 0,
  armDelay: 0.05,
  fistTurn: -1,
  crownTrail: 0.08,
  crownWhip: 0.06,
  coatTrail: 0.3,
  leftArm: {
    front: [
      [0.6, -0.35, 0.75],
      [-0.1, 0.25, 0.95],
    ],
    back: [
      [0.6, -0.6, 0.6],
      [-0.1, 0.05, 1],
    ],
  },
  rightArm: {
    front: [
      [0.75, -0.65, 0.1],
      [-0.75, -0.35, 0.55],
    ],
    back: [
      [0.75, -0.65, 0.05],
      [-0.75, -0.4, 0.5],
    ],
  },
};
