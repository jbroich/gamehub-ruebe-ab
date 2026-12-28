import type { Riding } from "./riding.ts";

export const knarzRiding: Riding = {
  // Holds on with both hands and hopes that it holds him.
  ride: {
    loopSeconds: 0.56,
    keys: [
      [
        0,
        {
          tilt: [0.3, 0, 0.05],
          chest: [0.1, 0.05, 0],
          leftArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          rightArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          wrists: [0, -3],
          leftFoot: [0.64, 0.07, 0.16, 0.25],
          rightFoot: [0.64, 0.07, 0.08, 0.1],
          crown: [-0.4, 0.1],
          expression: "STRAINED",
        },
      ],
      [
        0.28,
        {
          tilt: [0.18, 0, -0.05],
          chest: [0.02, -0.05, 0],
          leftArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          rightArm: [
            [0.45, -0.65, 0.65],
            [-0.35, -0.3, 1],
          ],
          wrists: [0, -3],
          leftFoot: [0.64, 0.07, 0.16, 0.25],
          rightFoot: [0.64, 0.07, 0.08, 0.1],
          crown: [0.35, -0.1],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // The wheel disappears between his fists.
  drive: {
    loopSeconds: 1.4,
    keys: [
      [
        0,
        {
          tilt: [0.06, 0, 0.03],
          chest: [0.08, 0.06, 0],
          leftArm: [
            [0.5, -0.5, 0.6],
            [-0.35, 0.2, 1],
          ],
          rightArm: [
            [0.5, -0.5, 0.6],
            [-0.35, 0.2, 1],
          ],
          leftFoot: [0.42, 0.2, 0.37, -0.35],
          rightFoot: [0.42, 0.2, 0.35, -0.25],
          crown: [-0.1, 0.05],
          expression: "CALM",
        },
      ],
      [
        0.7,
        {
          tilt: [0.08, 0, -0.03],
          chest: [0.1, -0.06, 0],
          leftArm: [
            [0.5, -0.4, 0.65],
            [-0.35, 0.25, 1],
          ],
          rightArm: [
            [0.5, -0.6, 0.6],
            [-0.35, 0.15, 1],
          ],
          leftFoot: [0.42, 0.2, 0.37, -0.35],
          rightFoot: [0.42, 0.2, 0.35, -0.25],
          crown: [-0.1, -0.05],
          expression: "CALM",
        },
      ],
    ],
  },
  // Pulls as if the canal owed him money.
  row: {
    keys: [
      [
        0,
        {
          tilt: [0.4, 0, 0],
          chest: [0.15, 0, 0],
          leftArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          rightArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          leftFoot: [0.42, 0.2, 0.37, -0.35],
          rightFoot: [0.42, 0.2, 0.35, -0.25],
          crown: [0.3, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.55,
        {
          tilt: [0.01, 0, 0],
          chest: [0.05, 0, 0],
          leftArm: [
            [0.4, -0.55, 0.75],
            [-0.25, 0.05, 1],
          ],
          rightArm: [
            [0.4, -0.55, 0.75],
            [-0.25, 0.05, 1],
          ],
          leftFoot: [0.42, 0.2, 0.37, -0.35],
          rightFoot: [0.42, 0.2, 0.35, -0.25],
          crown: [-0.2, 0],
          expression: "STRAINED",
        },
      ],
      [
        1,
        {
          tilt: [-0.28, 0, 0],
          chest: [-0.1, 0, 0],
          leftArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          rightArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          leftFoot: [0.42, 0.2, 0.37, -0.35],
          rightFoot: [0.42, 0.2, 0.35, -0.25],
          crown: [-0.4, 0],
          expression: "STRAINED",
        },
      ],
    ],
  },
};
