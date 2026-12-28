import type { LimbPose } from "../pose.ts";
import type { Riding } from "./riding.ts";

const raised: LimbPose = [
  [0.9, 0.4, 0.25],
  [0.3, 0.9, 0.35],
];
export const lockeRiding: Riding = {
  // Drives it on with the handbag. It obeys, like everybody.
  ride: {
    loopSeconds: 0.56,
    keys: [
      [
        0,
        {
          tilt: [0.12, 0, 0.05],
          chest: [0.05, -0.15, 0],
          leftArm: raised,
          rightArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          leftFoot: [0.48, 0.07, 0.16, 0.25],
          rightFoot: [0.48, 0.07, 0.08, 0.1],
          crown: [-0.2, 0.05],
          pendulum: [-0.8, 0.3],
          expression: "STRAINED",
        },
      ],
      [
        0.28,
        {
          tilt: [0.18, 0, -0.04],
          chest: [0.1, 0.2, 0],
          leftArm: [
            [0.8, 0.1, 0.3],
            [0.5, 0.2, 0.8],
          ],
          rightArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          leftFoot: [0.48, 0.07, 0.16, 0.25],
          rightFoot: [0.48, 0.07, 0.08, 0.1],
          crown: [0.15, -0.05],
          pendulum: [0.9, 0.1],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Has driven a forklift since before there were licenses.
  drive: {
    loopSeconds: 1.8,
    keys: [
      [
        0,
        {
          tilt: [0.04, 0, 0.02],
          chest: [0.08, 0.04, 0],
          leftArm: [
            [0.4, -0.45, 0.7],
            [-0.3, 0.35, 1],
          ],
          rightArm: [
            [0.4, -0.45, 0.7],
            [-0.3, 0.35, 1],
          ],
          leftFoot: [0.29, 0.18, 0.31, -0.35],
          rightFoot: [0.29, 0.18, 0.29, -0.25],
          crown: [-0.05, 0.03],
          pendulum: [0.1, 0.1],
          expression: "CALM",
        },
      ],
      [
        0.9,
        {
          tilt: [0.05, 0, -0.02],
          chest: [0.09, -0.04, 0],
          leftArm: [
            [0.4, -0.4, 0.7],
            [-0.3, 0.4, 1],
          ],
          rightArm: [
            [0.4, -0.5, 0.7],
            [-0.3, 0.3, 1],
          ],
          leftFoot: [0.29, 0.18, 0.31, -0.35],
          rightFoot: [0.29, 0.18, 0.29, -0.25],
          crown: [-0.05, -0.03],
          pendulum: [-0.1, -0.1],
          expression: "CALM",
        },
      ],
    ],
  },
  // Sits as straight as in church and pulls twice as hard.
  row: {
    keys: [
      [
        0,
        {
          tilt: [0.28, 0, 0],
          chest: [0.15, 0, 0],
          leftArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          rightArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          leftFoot: [0.29, 0.18, 0.31, -0.35],
          rightFoot: [0.29, 0.18, 0.29, -0.25],
          crown: [0.3, 0],
          pendulum: [0.1, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.55,
        {
          tilt: [0.0, 0, 0],
          chest: [0.05, 0, 0],
          leftArm: [
            [0.4, -0.55, 0.75],
            [-0.25, 0.05, 1],
          ],
          rightArm: [
            [0.4, -0.55, 0.75],
            [-0.25, 0.05, 1],
          ],
          leftFoot: [0.29, 0.18, 0.31, -0.35],
          rightFoot: [0.29, 0.18, 0.29, -0.25],
          crown: [-0.2, 0],
          pendulum: [0.1, 0],
          expression: "STRAINED",
        },
      ],
      [
        1,
        {
          tilt: [-0.18, 0, 0],
          chest: [-0.1, 0, 0],
          leftArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          rightArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          leftFoot: [0.29, 0.18, 0.31, -0.35],
          rightFoot: [0.29, 0.18, 0.29, -0.25],
          crown: [-0.4, 0],
          pendulum: [0.1, 0],
          expression: "CALM",
        },
      ],
    ],
  },
};
