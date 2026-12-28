import type { GaitPlan } from "../gait.ts";

/** Tiny, quick steps, and the bag held away from everything that might clank. */
export const lockeSneak: GaitPlan = {
  speed: 3.1,
  stride: 1.45,
  contact: 0.54,
  reach: 0.28,
  heelStrike: -0.3,
  pushOff: 0.6,
  lift: 0.17,
  kick: 0,
  width: 0.17,
  toesOut: 0.15,
  kneeOut: 0.3,
  crouch: 0.04,
  bounce: -0.02,
  stomp: 0.1,
  sway: 0.03,
  roll: 0.06,
  hipTwist: 0.08,
  chestTwist: -0.02,
  lean: 0.22,
  chestLean: 0.1,
  nod: 0.015,
  squash: 0.005,
  armJerk: 0,
  armDelay: 0.03,
  fistTurn: -1,
  crownTrail: 0.04,
  crownWhip: 0.08,
  coatTrail: 0.12,
  pendulum: { trail: 0.05, withArm: 0.06, withStep: 0.05, sideways: 0.05 },
  leftArm: {
    front: [
      [0.95, 0.05, 0.35],
      [0.7, 0.1, 0.6],
    ],
    back: [
      [0.95, -0.05, 0.3],
      [0.75, 0, 0.6],
    ],
  },
  rightArm: {
    front: [
      [0.6, -0.25, 0.75],
      [-0.35, 0.75, 0.5],
    ],
    back: [
      [0.65, -0.4, 0.65],
      [-0.35, 0.65, 0.6],
    ],
  },
};
