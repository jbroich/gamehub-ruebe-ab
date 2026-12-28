import type { LimbPose } from "../pose.ts";
import type { Brawl } from "./brawl.ts";

const knuckles: LimbPose = [
  [0.7, -0.4, 0.5],
  [-0.3, 0.7, 0.75],
];
/** The bag circles at her side, and everybody hears the bricks in it. */
const swinging: LimbPose = [
  [0.95, -0.1, 0.25],
  [0.6, -0.2, 0.6],
];
/** The best leather there was, in 1961. */
const bagInFront: LimbPose = [
  [0.35, 0.25, 0.9],
  [-0.45, 0.6, 0.65],
];

/** Has raised five of these and is not impressed. */
export const lockeBrawl: Brawl = {
  guard: {
    loopSeconds: 1.4,
    keys: [
      [
        0,
        {
          hips: [0.03, -0.02, 0.02],
          tilt: [0.05, 0.12, 0.03],
          chest: [0.06, 0.1, 0],
          leftArm: swinging,
          rightArm: knuckles,
          leftFoot: [0.24, 0, 0.14, 0],
          rightFoot: [0.26, 0, -0.1, 0.1],
          pendulum: [-0.6, -0.3],
          crown: [0.05, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.7,
        {
          hips: [-0.03, -0.04, 0.02],
          tilt: [0.05, 0.02, -0.03],
          chest: [0.06, 0, 0],
          leftArm: swinging,
          rightArm: knuckles,
          leftFoot: [0.24, 0, 0.14, 0],
          rightFoot: [0.26, 0, -0.1, 0.1],
          pendulum: [0.7, -0.3],
          crown: [-0.05, 0],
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
          hips: [0, -0.06, -0.05],
          tilt: [0.04, 0.12, 0],
          chest: [0.05, 0.15, 0],
          leftArm: bagInFront,
          rightArm: bagInFront,
          leftFoot: [0.26, 0, 0.12, 0],
          rightFoot: [0.28, 0, -0.14, 0.15],
          pendulum: [0.7, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.14,
        {
          hips: [0, -0.08, -0.08],
          tilt: [0.06, 0.12, 0],
          chest: [0.08, 0.15, 0],
          leftArm: bagInFront,
          rightArm: bagInFront,
          leftFoot: [0.26, 0, 0.12, 0],
          rightFoot: [0.28, 0, -0.14, 0.2],
          pendulum: [0.2, 0],
          crown: [0.2, 0],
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
          hips: [0, 0, -0.04],
          tilt: [-0.02, 0.1, 0],
          chest: [-0.08, 0.2, 0.05],
          leftArm: [
            [0.8, -0.5, -0.5],
            [0.2, -0.6, -0.5],
          ],
          rightArm: [
            [0.6, 0.55, 0.7],
            [0.3, 0.7, 0.8],
          ],
          leftFoot: [0.24, 0, -0.06, 0.1],
          rightFoot: [0.24, 0, 0.12, 0],
          pendulum: [-0.4, 0],
          crown: [-0.2, 0],
          expression: "HIT",
        },
      ],
      [
        0.3,
        {
          hips: [0, 0.02, -0.05],
          tilt: [-0.03, 0.12, 0],
          chest: [-0.12, 0.24, 0.08],
          leftArm: [
            [0.8, -0.5, -0.5],
            [0.2, -0.6, -0.5],
          ],
          rightArm: [
            [0.6, 0.8, 0.5],
            [0.35, 0.85, 0.6],
          ],
          leftFoot: [0.24, 0, -0.06, 0.2],
          rightFoot: [0.24, 0, 0.12, 0],
          pendulum: [-0.7, 0],
          crown: [-0.1, -0.1],
          expression: "HIT",
        },
      ],
    ],
  },
};
