import type { GaitPlan } from "../gait.ts";

/** Sneaks as if somebody was watching, which he hopes. */
export const kolbenSneak: GaitPlan = {
  speed: 3.1,
  stride: 2,
  contact: 0.51,
  reach: 0.48,
  heelStrike: -0.5,
  pushOff: 0.7,
  lift: 0.36,
  kick: 0.04,
  width: 0.18,
  toesOut: 0.2,
  kneeOut: 0.4,
  crouch: 0.18,
  bounce: -0.05,
  stomp: 0.1,
  sway: 0.07,
  roll: 0.09,
  hipTwist: 0.16,
  chestTwist: 0.14,
  lean: 0.16,
  chestLean: 0.1,
  nod: -0.02,
  squash: 0,
  armJerk: 0.05,
  armDelay: 0.04,
  fistTurn: 0,
  crownTrail: 0.12,
  crownWhip: 0.2,
  coatTrail: 0.25,
  pendulum: { trail: 0, withArm: 0, withStep: 0.06, sideways: 0.12 },
  leftArm: {
    front: [
      [0.8, 0, 0.65],
      [0.15, 0.85, 0.5],
    ],
    back: [
      [0.85, -0.3, 0.5],
      [0.1, 0.5, 0.85],
    ],
  },
  rightArm: {
    front: [
      [0.8, 0, 0.65],
      [0.15, 0.85, 0.5],
    ],
    back: [
      [0.85, -0.3, 0.5],
      [0.1, 0.5, 0.85],
    ],
  },
};
