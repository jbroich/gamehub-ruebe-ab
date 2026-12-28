import type { LimbPose } from "../pose.ts";
import type { Brawl } from "./brawl.ts";

const claw: LimbPose = [
  [0.85, 0.35, 0.4],
  [0.1, 0.8, 0.7],
];
const lowClaw: LimbPose = [
  [0.85, -0.4, 0.4],
  [-0.1, 0.1, 1],
];
/** Two sticks, crossed in front of the only good eye. */
const crossed: LimbPose = [
  [0.4, 0.15, 0.85],
  [-0.5, 0.95, 0.1],
];

/** Has seen this in a film once, and that film was badly cut. */
export const splitterBrawl: Brawl = {
  guard: {
    loopSeconds: 1.1,
    keys: [
      [
        0,
        {
          hips: [0.1, -0.16, 0.02],
          tilt: [0.1, 0.1, 0.1],
          chest: [0.15, 0.1, 0.06],
          leftArm: claw,
          rightArm: lowClaw,
          leftFoot: [0.4, 0, 0.2, 0],
          rightFoot: [0.36, 0.08, -0.1, 0.3],
          crown: [0.2, 0.3],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.55,
        {
          hips: [-0.1, -0.2, 0.02],
          tilt: [0.1, -0.1, -0.1],
          chest: [0.15, -0.1, -0.06],
          leftArm: lowClaw,
          rightArm: claw,
          leftFoot: [0.36, 0.08, 0.14, 0.2],
          rightFoot: [0.4, 0, -0.14, 0.1],
          crown: [0.2, -0.3],
          hasOpenHands: true,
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
          hips: [0, -0.22, -0.08],
          chest: [0.1, 0, 0],
          leftArm: crossed,
          rightArm: crossed,
          leftFoot: [0.2, 0.42, 0.3, -0.1],
          rightFoot: [0.16, 0, -0.1, 0],
          crown: [0.5, 0],
          expression: "HIT",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.26, -0.12],
          chest: [0.16, 0, 0],
          leftArm: crossed,
          rightArm: crossed,
          leftFoot: [0.16, 0.5, 0.28, -0.1],
          rightFoot: [0.16, 0, -0.1, 0],
          crown: [-0.3, 0],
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
          hips: [0, -0.02, -0.1],
          tilt: [-0.06, -0.1, 0],
          chest: [-0.2, -0.2, -0.08],
          leftArm: [
            [0.4, 0.8, 0.6],
            [0.1, 0.8, 0.8],
          ],
          rightArm: [
            [0.7, -0.6, -0.5],
            [-0.4, -0.5, -0.6],
          ],
          leftFoot: [0.24, 0, 0.24, -0.1],
          rightFoot: [0.28, 0, -0.16, 0.4],
          crown: [-0.7, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.3,
        {
          hips: [0, 0.02, -0.14],
          tilt: [-0.1, -0.12, 0],
          chest: [-0.26, -0.24, -0.12],
          leftArm: [
            [0.25, 1, 0.4],
            [0.05, 0.95, 0.5],
          ],
          rightArm: [
            [0.7, -0.6, -0.5],
            [-0.5, -0.4, -0.6],
          ],
          leftFoot: [0.24, 0.1, 0.3, -0.3],
          rightFoot: [0.28, 0, -0.14, 0.4],
          crown: [-0.3, 0.2],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
};
