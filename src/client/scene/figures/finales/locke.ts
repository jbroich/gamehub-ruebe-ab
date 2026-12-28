import type { LimbPose } from "../pose.ts";
import type { Finale } from "./finale.ts";

const carrying: LimbPose = [
  [0.85, -0.5, 0],
  [0.25, -0.75, 0.25],
];
/** High above the perm, so that the bag has room for a whole turn. */
const swinging: LimbPose = [
  [0.95, 0.3, 0.15],
  [0.75, 0.5, 0.35],
];
const threatening: LimbPose = [
  [0.75, -0.45, 0.25],
  [-0.25, 0.75, 0.75],
];
const raised: LimbPose = [
  [0.9, 0.45, 0.2],
  [0.2, 1, 0.25],
];
const onHip: LimbPose = [
  [0.85, -0.7, -0.15],
  [-0.75, -0.55, 0.35],
];
const planted = {
  leftFoot: [0.32, 0, 0.06, 0],
  rightFoot: [0.32, 0, -0.04, 0],
} as const;
const round = 2 * Math.PI;

/** Lets the handbag circle twice, and it comes down like the last judgment. */
export const lockeFinale: Finale = {
  triumph: {
    keys: [
      [
        0,
        {
          ...planted,
          leftArm: swinging,
          rightArm: onHip,
          pendulum: [0, 0],
          expression: "CALM",
        },
      ],
      [
        0.2,
        {
          ...planted,
          hips: [0.03, -0.05, 0],
          chest: [0.06, -0.15, 0],
          leftArm: swinging,
          rightArm: onHip,
          pendulum: [-0.8, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.65,
        {
          ...planted,
          hips: [-0.02, 0, 0],
          chest: [-0.08, 0.1, 0],
          leftArm: swinging,
          rightArm: threatening,
          crown: [-0.2, 0],
          pendulum: [round * 0.8, 0],
          expression: "STRAINED",
        },
      ],
      [
        1.05,
        {
          ...planted,
          hips: [0.02, -0.02, 0],
          chest: [-0.05, -0.05, 0],
          leftArm: swinging,
          rightArm: threatening,
          crown: [0.15, 0],
          pendulum: [round * 1.8, 0],
          expression: "STRAINED",
        },
      ],
      [
        1.3,
        {
          ...planted,
          hips: [0, 0.02, 0],
          tilt: [-0.1, 0, 0],
          chest: [-0.16, 0.12, 0],
          leftArm: raised,
          rightArm: raised,
          crown: [-0.35, 0],
          pendulum: [round * 2.45, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.48,
        {
          ...planted,
          hips: [0, -0.1, 0.03],
          tilt: [0.16, 0, 0],
          chest: [0.2, 0.1, 0],
          leftArm: [
            [0.75, -0.55, 0.45],
            [0.2, -0.6, 0.75],
          ],
          rightArm: threatening,
          swell: 0.04,
          crown: [0.55, 0],
          pendulum: [round * 3, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.9,
        {
          ...planted,
          chest: [-0.06, 0.05, 0],
          leftArm: carrying,
          rightArm: raised,
          crown: [-0.15, 0],
          pendulum: [round * 3, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.3,
        {
          ...planted,
          hips: [0.02, -0.04, 0],
          chest: [0.03, -0.08, 0],
          leftArm: carrying,
          rightArm: threatening,
          crown: [0.12, 0],
          pendulum: [round * 3 + 0.15, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.7,
        {
          ...planted,
          hips: [-0.02, 0, 0],
          chest: [-0.08, 0.08, 0],
          leftArm: carrying,
          rightArm: raised,
          crown: [-0.15, 0],
          pendulum: [round * 3 - 0.1, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        3.4,
        {
          ...planted,
          chest: [-0.1, -0.06, 0],
          leftArm: carrying,
          rightArm: raised,
          crown: [-0.05, 0],
          pendulum: [round * 3, 0],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // The bag goes around once more, in case somebody wants to throw again.
  pelted: {
    keys: [
      [
        0,
        {
          tilt: [-0.12, 0, 0],
          chest: [-0.14, 0.1, 0],
          leftArm: carrying,
          rightArm: raised,
          crown: [-0.6, 0],
          pendulum: [0.5, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.35,
        {
          hips: [0, -0.04, 0],
          chest: [0.1, -0.1, 0],
          leftArm: swinging,
          rightArm: onHip,
          crown: [0.3, 0],
          pendulum: [-0.8, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.85,
        {
          chest: [-0.05, 0.12, 0],
          leftArm: swinging,
          rightArm: threatening,
          pendulum: [round, 0],
          expression: "STRAINED",
        },
      ],
      [
        1.2,
        {
          hips: [0, -0.02, 0],
          tilt: [0.06, 0, 0],
          chest: [0.05, 0.08, 0],
          leftArm: carrying,
          rightArm: raised,
          crown: [0.1, 0],
          pendulum: [round, 0],
          expression: "HIT",
        },
      ],
      [
        1.5,
        {
          hips: [0, -0.02, 0],
          tilt: [0.08, 0, 0],
          chest: [0.08, 0.08, 0],
          leftArm: carrying,
          rightArm: threatening,
          crown: [0.2, 0],
          pendulum: [round, 0],
          expression: "STRAINED",
        },
      ],
    ],
  },
};
