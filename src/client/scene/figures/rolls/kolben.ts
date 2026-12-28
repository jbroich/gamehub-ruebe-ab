import type { ClipPlan, Sketch } from "../clip.ts";
import type { LimbPose } from "../pose.ts";

const squeezed: LimbPose = [
  [0.75, -0.65, 0.2],
  [-0.35, 0.55, 0.75],
];
const flung: LimbPose = [
  [0.95, 0.25, -0.1],
  [0.85, 0.5, 0],
];
const flexing: LimbPose = [
  [0.95, 0.05, 0.1],
  [0.05, 1, 0.2],
];
/** At what he has done. */
const showing: LimbPose = [
  [0.5, -0.4, 0.8],
  [0.35, -0.15, 0.95],
];
const wide = {
  leftFoot: [0.42, 0, 0.12, 0],
  rightFoot: [0.42, 0, -0.08, 0],
} as const;

/** Too much sun: everything in there wants to get out. */
const swelling = (depth: number, side: number): Sketch => ({
  ...wide,
  hips: [side * 0.03, -0.32 * depth, 0],
  tilt: [0.12 * depth, 0, side * 0.04],
  chest: [0.2 * depth, side * 0.08, side * 0.06],
  leftArm: squeezed,
  rightArm: squeezed,
  swell: 0.055 * depth,
  crown: [0.4 * depth, side * 0.3],
  expression: "STRAINED",
});
const popped = (strength: number, side: number): Sketch => ({
  ...wide,
  hips: [0, 0.04 * strength, 0],
  tilt: [-0.12 * strength, 0, 0],
  chest: [-0.2 * strength, side * 0.15, side * 0.05],
  leftArm: flung,
  rightArm: flung,
  swell: -0.04 * strength,
  crown: [-0.5 * strength, side * 0.3],
  pendulum: [0.6 * strength, 0],
  hasOpenHands: true,
  expression: "TRIUMPHANT",
});

/** Gets too hot, and pops. The dice were somewhere among the grains. */
export const kolbenRoll: ClipPlan = {
  keys: [
    [0, swelling(0.3, 0)],
    [0.1, swelling(0.55, 1)],
    [0.18, swelling(0.75, -1)],
    [0.26, swelling(0.9, 1)],
    [0.33, swelling(1, -1)],
    [0.4, swelling(1.05, 1)],
    [0.48, popped(1, 0)],
    [0.57, popped(0.1, 1)],
    [0.65, popped(0.9, -1)],
    [0.76, popped(0.2, 0)],
    [
      1.1,
      {
        ...wide,
        hips: [0.04, -0.05, 0],
        tilt: [0, -0.06, 0.03],
        chest: [-0.08, -0.12, 0.03],
        leftArm: showing,
        rightArm: flexing,
        hasOpenHands: true,
        expression: "TRIUMPHANT",
      },
    ],
  ],
};
