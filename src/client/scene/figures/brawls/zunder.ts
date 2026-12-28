import type { LimbPose } from "../pose.ts";
import type { Brawl } from "./brawl.ts";

const jab: LimbPose = [
  [0.7, -0.45, 0.6],
  [-0.35, 0.5, 0.85],
];
const cheekGuard: LimbPose = [
  [0.75, -0.7, 0.25],
  [-0.35, 0.95, 0.4],
];
/** Peeks through between both forearms. */
const shell: LimbPose = [
  [0.42, -0.2, 0.9],
  [-0.28, 1, 0.08],
];

/** Hops on the toes, because standing still is for vegetables. */
export const zunderBrawl: Brawl = {
  guard: {
    loopSeconds: 0.76,
    keys: [
      [
        0,
        {
          hips: [0.05, 0.03, 0.04],
          tilt: [0.1, 0.12, 0.04],
          chest: [0.08, 0.14, 0],
          leftArm: jab,
          rightArm: cheekGuard,
          leftFoot: [0.3, 0.06, 0.2, 0.5],
          rightFoot: [0.32, 0.02, -0.18, 0.7],
          crown: [0.12, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.38,
        {
          hips: [-0.04, -0.08, 0.04],
          tilt: [0.12, -0.05, -0.04],
          chest: [0.1, -0.06, 0],
          leftArm: cheekGuard,
          rightArm: jab,
          leftFoot: [0.3, 0, 0.2, 0.15],
          rightFoot: [0.32, 0, -0.18, 0.4],
          crown: [-0.15, 0],
          expression: "STRAINED",
        },
      ],
    ],
  },
  block: {
    keys: [
      [
        0,
        {
          hips: [0, -0.2, -0.04],
          tilt: [0.12, 0, 0],
          chest: [0.2, 0, 0],
          leftArm: shell,
          rightArm: shell,
          leftFoot: [0.3, 0, 0.22, 0],
          rightFoot: [0.34, 0, -0.24, 0.5],
          wrists: [0.2, 1.4],
          expression: "STRAINED",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.26, -0.06],
          tilt: [0.16, 0, 0],
          chest: [0.26, 0, 0],
          leftArm: shell,
          rightArm: shell,
          leftFoot: [0.3, 0, 0.22, 0],
          rightFoot: [0.34, 0, -0.24, 0.5],
          wrists: [0.2, 1.4],
          crown: [0.4, 0],
          expression: "STRAINED",
        },
      ],
    ],
  },
  feint: {
    keys: [
      [
        0,
        {
          hips: [0, 0.02, -0.06],
          tilt: [-0.04, -0.1, 0],
          chest: [-0.12, -0.25, -0.06],
          leftArm: [
            [0.4, 0.75, 0.7],
            [0.1, 0.8, 0.75],
          ],
          rightArm: [
            [0.7, -0.6, -0.6],
            [-0.5, -0.5, -0.5],
          ],
          leftFoot: [0.28, 0, 0.18, 0.2],
          rightFoot: [0.3, 0, -0.16, 0.5],
          crown: [-0.5, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.3,
        {
          hips: [0, 0.05, -0.08],
          tilt: [-0.06, -0.12, 0],
          chest: [-0.18, -0.3, -0.1],
          leftArm: [
            [0.3, 0.95, 0.5],
            [0.02, 0.95, 0.5],
          ],
          rightArm: [
            [0.7, -0.6, -0.6],
            [-0.6, -0.4, -0.5],
          ],
          leftFoot: [0.28, 0, 0.18, 0.4],
          rightFoot: [0.3, 0, -0.16, 0.7],
          crown: [-0.3, 0.1],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
};
