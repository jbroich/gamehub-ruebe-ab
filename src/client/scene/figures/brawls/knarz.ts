import type { LimbPose } from "../pose.ts";
import type { Brawl } from "./brawl.ts";

const paw: LimbPose = [
  [0.8, -0.45, 0.45],
  [-0.05, 0.35, 0.95],
];
const heavyPaw: LimbPose = [
  [0.85, -0.6, 0.25],
  [0.05, 0.1, 1],
];
/** Both forearms are as wide as a door. */
const door: LimbPose = [
  [0.42, 0.1, 0.9],
  [-0.62, 0.75, 0.2],
];

/** A mountain that sways from one leg to the other. */
export const knarzBrawl: Brawl = {
  guard: {
    loopSeconds: 1.9,
    keys: [
      [
        0,
        {
          hips: [0.08, -0.06, 0.02],
          tilt: [0.12, 0.1, 0.06],
          chest: [0.08, 0.12, 0],
          leftArm: paw,
          rightArm: heavyPaw,
          leftFoot: [0.46, 0, 0.16, 0],
          rightFoot: [0.46, 0, -0.1, 0.1],
          crown: [0.05, 0.12],
          expression: "STRAINED",
        },
      ],
      [
        0.95,
        {
          hips: [-0.08, -0.06, 0.02],
          tilt: [0.12, -0.1, -0.06],
          chest: [0.08, -0.12, 0],
          leftArm: heavyPaw,
          rightArm: paw,
          leftFoot: [0.46, 0, 0.16, 0],
          rightFoot: [0.46, 0, -0.1, 0.1],
          crown: [0.05, -0.12],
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
          hips: [0, -0.1, -0.05],
          chest: [0.12, 0, 0],
          leftArm: door,
          rightArm: door,
          leftFoot: [0.48, 0, 0.12, 0],
          rightFoot: [0.48, 0, -0.14, 0.1],
          wrists: [0, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.14, -0.08],
          tilt: [0.06, 0, 0],
          chest: [0.16, 0, 0],
          swell: 0.03,
          leftArm: door,
          rightArm: door,
          leftFoot: [0.48, 0, 0.12, 0],
          rightFoot: [0.48, 0, -0.14, 0.1],
          wrists: [0, -1.6],
          crown: [0.3, 0],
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
          hips: [0, 0, -0.08],
          chest: [-0.12, -0.2, -0.05],
          leftArm: [
            [0.35, 0.7, 0.75],
            [0.05, 0.75, 0.8],
          ],
          rightArm: [
            [0.8, -0.6, -0.6],
            [-0.2, -0.3, -0.7],
          ],
          leftFoot: [0.44, 0, 0.14, 0],
          rightFoot: [0.44, 0, -0.12, 0.2],
          crown: [-0.4, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.3,
        {
          hips: [0, 0.02, -0.1],
          tilt: [-0.05, 0, -0.03],
          chest: [-0.16, -0.25, -0.08],
          leftArm: [
            [0.3, 0.85, 0.65],
            [0.02, 0.9, 0.65],
          ],
          rightArm: [
            [0.8, -0.6, -0.6],
            [-0.3, -0.2, -0.7],
          ],
          leftFoot: [0.44, 0, 0.14, 0],
          rightFoot: [0.44, 0, -0.12, 0.25],
          crown: [-0.2, 0.1],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
};
