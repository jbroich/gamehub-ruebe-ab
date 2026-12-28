import type { LimbPose } from "../pose.ts";
import type { Finale } from "./finale.ts";

const guard: LimbPose = [
  [0.75, -0.7, 0.35],
  [-0.35, 0.65, 0.75],
];
const jab: LimbPose = [
  [0.35, -0.05, 1],
  [-0.2, 0.1, 1],
];
const drawnBack: LimbPose = [
  [0.8, -0.6, -0.55],
  [-0.05, 0.05, 1],
];
/** Out of the way of what comes next. */
const spreadBack: LimbPose = [
  [0.85, -0.35, -0.6],
  [0.55, -0.55, -0.5],
];
const onHip: LimbPose = [
  [0.85, -0.65, -0.25],
  [-0.7, -0.6, 0.35],
];
const aloft: LimbPose = [
  [0.55, 0.85, 0.1],
  [0.1, 1, 0.1],
];
const hanging: LimbPose = [
  [0.4, -0.95, 0.15],
  [0, -1, 0.25],
];
const wide = {
  leftFoot: [0.42, 0, 0.12, 0],
  rightFoot: [0.42, 0, -0.1, 0.1],
} as const;

/** Hits the air four times, takes a deep breath, and spits fire at the sky. */
export const zunderFinale: Finale = {
  triumph: {
    keys: [
      [0, { ...wide, chest: [0.1, 0, 0], leftArm: guard, rightArm: guard }],
      [
        0.14,
        {
          ...wide,
          hips: [0.02, -0.08, 0.04],
          chest: [0.1, 0.35, 0],
          leftArm: jab,
          rightArm: guard,
          expression: "STRAINED",
        },
      ],
      [
        0.3,
        {
          ...wide,
          hips: [-0.02, -0.08, 0.04],
          chest: [0.1, -0.35, 0],
          leftArm: guard,
          rightArm: jab,
          expression: "STRAINED",
        },
      ],
      [
        0.46,
        {
          ...wide,
          hips: [0.02, -0.1, 0.05],
          chest: [0.12, 0.4, 0],
          leftArm: jab,
          rightArm: guard,
          expression: "STRAINED",
        },
      ],
      [
        0.85,
        {
          ...wide,
          hips: [0, 0, -0.08],
          tilt: [-0.12, 0, 0],
          chest: [-0.3, 0, 0],
          leftArm: drawnBack,
          rightArm: drawnBack,
          swell: 0.045,
          crown: [-0.5, 0],
          expression: "CALM",
        },
      ],
      [
        1.05,
        {
          ...wide,
          hips: [0, -0.1, 0.08],
          tilt: [0.05, 0, 0],
          chest: [-0.12, 0.1, 0],
          leftArm: spreadBack,
          rightArm: spreadBack,
          swell: -0.03,
          crown: [0.7, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.6,
        {
          ...wide,
          hips: [0, -0.1, 0.08],
          tilt: [0.05, 0, 0],
          chest: [-0.14, -0.15, 0],
          leftArm: spreadBack,
          rightArm: spreadBack,
          swell: -0.03,
          crown: [0.5, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.15,
        {
          ...wide,
          hips: [0, -0.08, 0.05],
          tilt: [0.03, 0, 0],
          chest: [-0.12, 0.1, 0],
          leftArm: spreadBack,
          rightArm: spreadBack,
          crown: [0.3, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.55,
        {
          ...wide,
          hips: [0, 0, 0],
          tilt: [-0.05, 0, 0],
          chest: [-0.12, 0, 0],
          leftArm: aloft,
          rightArm: aloft,
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.8,
        {
          ...wide,
          hips: [0, -0.07, 0],
          chest: [0, 0.05, 0],
          leftArm: [
            [0.7, 0.55, 0.2],
            [0, 1, 0.2],
          ],
          rightArm: [
            [0.7, 0.55, 0.2],
            [0, 1, 0.2],
          ],
          expression: "TRIUMPHANT",
        },
      ],
      [
        3.05,
        {
          ...wide,
          tilt: [-0.05, 0, 0],
          chest: [-0.12, 0, 0],
          leftArm: aloft,
          rightArm: aloft,
          expression: "TRIUMPHANT",
        },
      ],
      [
        3.6,
        {
          ...wide,
          hips: [0.05, -0.03, 0],
          tilt: [0, -0.1, 0.04],
          chest: [-0.08, -0.12, 0],
          leftArm: onHip,
          rightArm: onHip,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Fights the next two tomatoes, which never come, and then sees the shorts.
  pelted: {
    keys: [
      [
        0,
        {
          hips: [0, -0.03, -0.06],
          tilt: [-0.2, 0.1, 0],
          chest: [-0.15, 0.2, 0],
          leftArm: hanging,
          rightArm: guard,
          crown: [-0.7, 0],
          expression: "HIT",
        },
      ],
      [
        0.35,
        {
          hips: [0, -0.1, 0.04],
          chest: [0.12, 0.35, 0],
          leftArm: jab,
          rightArm: guard,
          expression: "STRAINED",
        },
      ],
      [
        0.55,
        {
          hips: [0, -0.1, 0.05],
          chest: [0.12, -0.4, 0],
          leftArm: guard,
          rightArm: jab,
          expression: "STRAINED",
        },
      ],
      [
        0.8,
        {
          hips: [0, -0.08, 0],
          chest: [0.08, 0, 0],
          leftArm: guard,
          rightArm: guard,
          expression: "STRAINED",
        },
      ],
      [
        1.25,
        {
          hips: [0, -0.05, 0],
          tilt: [0.08, 0, 0],
          chest: [0.4, 0, 0],
          leftArm: hanging,
          rightArm: hanging,
          crown: [0.6, 0],
          expression: "SULKING",
        },
      ],
    ],
  },
};
