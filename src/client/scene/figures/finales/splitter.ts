import type { LimbPose } from "../pose.ts";
import type { Finale } from "./finale.ts";

// A shovel lies across the belly, its handle points up to the right side of the
// picture. One hand holds it there, the other one beats it like strings.
const onHandle: LimbPose = [
  [0.75, -0.45, 0.4],
  [0.35, 0.45, 0.8],
];
const strokeUp: LimbPose = [
  [0.75, -0.6, 0.3],
  [-0.75, -0.1, 0.65],
];
const strokeDown: LimbPose = [
  [0.7, -0.75, 0.25],
  [-0.65, -0.5, 0.6],
];
const windmill: LimbPose = [
  [0.55, 0.85, 0.15],
  [0.15, 1, 0.1],
];
const swingingDown: LimbPose = [
  [0.95, 0, 0.3],
  [0.6, -0.55, 0.6],
];
const dangling: LimbPose = [
  [0.5, -0.85, 0.15],
  [0.1, -0.95, 0.35],
];
const tasting: LimbPose = [
  [0.55, -0.35, 0.75],
  [-0.5, 0.85, 0.25],
];
const wide = {
  leftFoot: [0.55, 0, 0.12, 0],
  rightFoot: [0.55, 0, -0.08, 0],
} as const;

/** One stroke of the shovel, with the whole body and all leaves behind it. */
function beat(at: number, roll: number) {
  return [
    [
      at,
      {
        ...wide,
        hips: [roll * 0.4, -0.2, 0],
        tilt: [-0.1, 0, roll * 0.3],
        chest: [-0.12, 0.1, roll],
        leftArm: strokeUp,
        rightArm: onHandle,
        crown: [-0.7, roll * 2],
        expression: "TRIUMPHANT",
      },
    ],
    [
      at + 0.16,
      {
        ...wide,
        hips: [roll * 0.4, -0.3, 0],
        tilt: [0.08, 0, roll * 0.3],
        chest: [0.32, 0.1, roll],
        leftArm: strokeDown,
        rightArm: onHandle,
        crown: [1, roll * 2],
        expression: "TRIUMPHANT",
      },
    ],
  ] as const;
}

/** Plays a shovel until even the leaves have had enough. */
export const splitterFinale: Finale = {
  triumph: {
    keys: [
      [
        0,
        {
          ...wide,
          hips: [0, -0.1, 0],
          chest: [0.3, 0.1, 0],
          leftArm: strokeDown,
          rightArm: onHandle,
          crown: [0.8, 0],
          expression: "CALM",
        },
      ],
      [
        0.4,
        {
          ...wide,
          hips: [0, -0.05, 0],
          tilt: [-0.12, 0, 0],
          chest: [-0.2, 0.15, 0],
          leftArm: windmill,
          rightArm: onHandle,
          crown: [-0.6, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.55,
        {
          ...wide,
          hips: [0, -0.2, 0],
          chest: [0.1, 0.05, 0],
          leftArm: swingingDown,
          rightArm: onHandle,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.68,
        {
          ...wide,
          hips: [0, -0.32, 0],
          tilt: [0.1, 0, 0],
          chest: [0.35, 0.05, 0],
          leftArm: strokeDown,
          rightArm: onHandle,
          crown: [1.1, 0],
          expression: "TRIUMPHANT",
        },
      ],
      ...beat(0.95, 0.08),
      ...beat(1.35, -0.08),
      ...beat(1.75, 0.08),
      ...beat(2.15, -0.08),
      [
        2.6,
        {
          ...wide,
          hips: [0, -0.05, 0],
          tilt: [-0.14, 0, 0],
          chest: [-0.24, 0.15, 0],
          leftArm: windmill,
          rightArm: onHandle,
          crown: [-0.8, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.74,
        {
          ...wide,
          hips: [0, -0.2, 0],
          chest: [0.05, 0.05, 0],
          leftArm: swingingDown,
          rightArm: onHandle,
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.88,
        {
          ...wide,
          hips: [0, -0.32, 0],
          tilt: [0.08, 0, 0],
          chest: [0.3, 0.05, 0],
          leftArm: strokeDown,
          rightArm: onHandle,
          crown: [1.1, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        3.5,
        {
          ...wide,
          hips: [0.04, -0.12, 0],
          tilt: [-0.1, 0, 0.04],
          chest: [-0.16, 0.2, 0.05],
          leftArm: windmill,
          rightArm: onHandle,
          crown: [-0.4, 0.2],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // It is not the worst thing he has eaten today.
  pelted: {
    keys: [
      [
        0,
        {
          hips: [0, -0.06, -0.08],
          tilt: [-0.25, 0.12, 0.05],
          chest: [-0.28, 0.2, 0.08],
          leftArm: [
            [0.9, 0.25, 0.3],
            [0.7, 0.6, 0.3],
          ],
          rightArm: [
            [0.9, 0, 0.35],
            [0.7, 0.4, 0.5],
          ],
          crown: [-1.1, 0.2],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.4,
        {
          hips: [0, -0.05, 0],
          chest: [0.35, 0, 0],
          leftArm: dangling,
          rightArm: dangling,
          crown: [0.8, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.75,
        {
          chest: [0.15, 0.1, 0],
          leftArm: tasting,
          rightArm: dangling,
          crown: [0.1, 0],
          hasOpenHands: true,
          expression: "CALM",
        },
      ],
      [
        1.3,
        {
          chest: [-0.05, 0.12, 0.06],
          leftArm: tasting,
          rightArm: dangling,
          crown: [-0.2, 0.2],
          hasOpenHands: true,
          expression: "CALM",
        },
      ],
    ],
  },
};
