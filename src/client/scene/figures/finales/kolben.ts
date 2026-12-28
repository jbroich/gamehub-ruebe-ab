import type { LimbPose } from "../pose.ts";
import type { Finale } from "./finale.ts";

const onQuiff: LimbPose = [
  [0.6, 0.8, 0.15],
  [-0.77, 0.64, 0.13],
];
const nearQuiff: LimbPose = [
  [0.75, 0.65, 0.2],
  [-0.55, 0.8, 0.2],
];
const flexing: LimbPose = [
  [0.95, 0.05, 0.1],
  [0.05, 1, 0.2],
];
/** At the other arm, so that nobody misses it. */
const pointing: LimbPose = [
  [0.35, -0.2, 0.9],
  [-0.95, 0.3, 0.15],
];
const drawnBack: LimbPose = [
  [0.8, -0.65, -0.3],
  [0, 0.2, 0.95],
];
const aloft: LimbPose = [
  [0.85, 0.5, 0.1],
  [0.45, 1, 0.1],
];
const hanging: LimbPose = [
  [0.45, -0.9, 0.2],
  [0.05, -1, 0.25],
];
const wide = {
  leftFoot: [0.42, 0, 0.1, 0],
  rightFoot: [0.42, 0, -0.08, 0],
} as const;

/** Combs the quiff, gets too hot, and pops. Then everybody may see the arms. */
export const kolbenFinale: Finale = {
  triumph: {
    keys: [
      [
        0,
        {
          ...wide,
          hips: [0.05, -0.02, 0],
          chest: [-0.05, 0.15, 0],
          leftArm: nearQuiff,
          rightArm: nearQuiff,
          crown: [0.1, 0],
          expression: "CALM",
        },
      ],
      [
        0.3,
        {
          ...wide,
          hips: [0.05, -0.02, 0],
          chest: [-0.12, 0.15, 0],
          leftArm: onQuiff,
          rightArm: onQuiff,
          crown: [-0.3, 0],
          hasOpenHands: true,
          expression: "CALM",
        },
      ],
      [
        0.65,
        {
          ...wide,
          hips: [0, -0.26, 0],
          tilt: [0.14, 0, 0],
          chest: [0.16, 0, 0],
          leftArm: drawnBack,
          rightArm: drawnBack,
          swell: 0.045,
          crown: [0.4, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.85,
        {
          ...wide,
          hips: [0, 0, 0],
          tilt: [-0.1, 0, 0],
          chest: [-0.2, 0, 0],
          leftArm: aloft,
          rightArm: aloft,
          swell: -0.03,
          crown: [-0.3, 0],
          coatTrail: 0.8,
          pendulum: [0.6, 0],
          burst: 0,
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.5,
        {
          ...wide,
          hips: [0.06, -0.05, 0],
          tilt: [0, -0.1, 0.05],
          chest: [-0.05, -0.2, 0.05],
          leftArm: pointing,
          rightArm: flexing,
          crown: [0.1, 0],
          pendulum: [0, 0.1],
          burst: 1,
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.2,
        {
          ...wide,
          hips: [0.06, -0.07, 0],
          tilt: [0, -0.1, 0.05],
          chest: [-0.08, -0.22, 0.05],
          leftArm: pointing,
          rightArm: flexing,
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.65,
        {
          ...wide,
          hips: [-0.06, -0.05, 0],
          tilt: [0, 0.1, -0.05],
          chest: [-0.05, 0.2, -0.05],
          leftArm: flexing,
          rightArm: pointing,
          pendulum: [0, -0.1],
          expression: "TRIUMPHANT",
        },
      ],
      [
        3.3,
        {
          ...wide,
          hips: [-0.06, -0.07, 0],
          tilt: [0, 0.1, -0.05],
          chest: [-0.08, 0.22, -0.05],
          leftArm: flexing,
          rightArm: pointing,
          expression: "TRIUMPHANT",
        },
      ],
      [
        3.8,
        {
          ...wide,
          tilt: [-0.05, 0, 0],
          chest: [-0.12, 0, 0],
          leftArm: flexing,
          rightArm: flexing,
          crown: [-0.1, 0],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Nothing matters but the quiff, and that is where it ended up.
  pelted: {
    keys: [
      [
        0,
        {
          hips: [0, -0.1, -0.04],
          tilt: [-0.08, 0, 0],
          chest: [0.05, 0, 0],
          leftArm: nearQuiff,
          rightArm: nearQuiff,
          crown: [-0.6, 0],
          pendulum: [0.5, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.35,
        {
          hips: [0, -0.18, 0],
          chest: [0.2, 0, 0],
          leftArm: onQuiff,
          rightArm: onQuiff,
          crown: [0.4, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.95,
        {
          hips: [0, -0.1, 0],
          chest: [0.1, 0.15, 0],
          leftArm: [
            [0.5, -0.3, 0.85],
            [-0.3, 0.6, 0.75],
          ],
          rightArm: onQuiff,
          crown: [0.2, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        1.45,
        {
          hips: [0, -0.08, 0],
          tilt: [0.08, 0, 0],
          chest: [0.28, 0, 0],
          leftArm: hanging,
          rightArm: hanging,
          crown: [0.7, 0],
          expression: "SULKING",
        },
      ],
    ],
  },
};
