import type { LimbPose } from "../pose.ts";
import type { Brawl } from "./brawl.ts";

const show: LimbPose = [
  [0.8, -0.3, 0.45],
  [-0.2, 0.75, 0.7],
];
const showLower: LimbPose = [
  [0.8, -0.55, 0.35],
  [-0.15, 0.5, 0.9],
];
/** Everything may break, but not the hair. */
const helmet: LimbPose = [
  [0.65, 0.62, 0.5],
  [-0.75, 0.65, -0.05],
];

/** Boxes for the audience, and always with his better side. */
export const kolbenBrawl: Brawl = {
  guard: {
    loopSeconds: 1.2,
    keys: [
      [
        0,
        {
          hips: [0.07, -0.05, 0.03],
          tilt: [0.03, 0.15, 0.06],
          chest: [-0.05, 0.15, 0.05],
          leftArm: show,
          rightArm: showLower,
          leftFoot: [0.28, 0, 0.2, 0],
          rightFoot: [0.3, 0.05, -0.16, 0.5],
          crown: [-0.1, 0.15],
          pendulum: [0.15, 0.1],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.6,
        {
          hips: [-0.07, -0.08, 0.03],
          tilt: [0.03, -0.05, -0.06],
          chest: [-0.05, -0.05, -0.05],
          leftArm: showLower,
          rightArm: show,
          leftFoot: [0.28, 0.03, 0.2, 0.3],
          rightFoot: [0.3, 0, -0.16, 0.15],
          crown: [0.1, -0.15],
          pendulum: [0.05, -0.1],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  block: {
    keys: [
      [
        0,
        {
          hips: [0, -0.16, -0.06],
          tilt: [0.1, 0, 0],
          chest: [0.18, 0, 0],
          leftArm: helmet,
          rightArm: helmet,
          leftFoot: [0.26, 0, 0.16, 0],
          rightFoot: [0.3, 0, -0.2, 0.35],
          pendulum: [0.3, 0],
          crown: [0.2, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.22, -0.1],
          tilt: [0.14, 0, 0],
          chest: [0.24, 0, 0],
          leftArm: helmet,
          rightArm: helmet,
          leftFoot: [0.26, 0, 0.16, 0],
          rightFoot: [0.3, 0, -0.2, 0.4],
          pendulum: [0.1, 0],
          crown: [0.3, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
  feint: {
    keys: [
      [
        0,
        {
          hips: [0.03, 0, -0.05],
          tilt: [-0.03, -0.12, 0],
          chest: [-0.12, -0.22, -0.05],
          leftArm: [
            [0.35, 0.65, 0.75],
            [0.1, 0.75, 0.8],
          ],
          rightArm: [
            [0.75, -0.65, -0.5],
            [-0.55, -0.5, -0.5],
          ],
          leftFoot: [0.24, 0, 0.2, 0],
          rightFoot: [0.3, 0, -0.12, 0.3],
          crown: [-0.4, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.3,
        {
          hips: [0.04, 0.02, -0.08],
          tilt: [-0.05, -0.14, 0.03],
          chest: [-0.18, -0.26, -0.08],
          leftArm: [
            [0.3, 0.9, 0.55],
            [0.05, 0.95, 0.55],
          ],
          rightArm: [
            [0.75, -0.65, -0.5],
            [-0.6, -0.4, -0.5],
          ],
          leftFoot: [0.24, 0, 0.2, 0],
          rightFoot: [0.3, 0, -0.12, 0.45],
          crown: [-0.2, 0.15],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
};
