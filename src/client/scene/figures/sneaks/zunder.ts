import type { GaitPlan } from "../gait.ts";

/** Ducks low like before a punch. Keeping quiet hurts him. */
export const zunderSneak: GaitPlan = {
  speed: 3.1,
  stride: 1.62,
  contact: 0.51,
  reach: 0.42,
  heelStrike: -0.45,
  pushOff: 0.8,
  lift: 0.3,
  kick: 0.05,
  width: 0.2,
  toesOut: 0.1,
  kneeOut: 0.45,
  crouch: 0.24,
  bounce: -0.05,
  stomp: 0.1,
  sway: 0.04,
  roll: 0.05,
  hipTwist: 0.14,
  chestTwist: 0.1,
  lean: 0.38,
  chestLean: 0.14,
  nod: 0.03,
  squash: 0,
  armJerk: 0.1,
  armDelay: 0.03,
  fistTurn: -1.2,
  crownTrail: 0.12,
  crownWhip: 0.14,
  coatTrail: 0,
  leftArm: {
    front: [
      [0.45, -0.45, 0.8],
      [-0.2, 0.75, 0.6],
    ],
    back: [
      [0.6, -0.7, 0.45],
      [-0.25, 0.35, 0.9],
    ],
  },
  rightArm: {
    front: [
      [0.45, -0.45, 0.8],
      [-0.2, 0.75, 0.6],
    ],
    back: [
      [0.6, -0.7, 0.45],
      [-0.25, 0.35, 0.9],
    ],
  },
};
