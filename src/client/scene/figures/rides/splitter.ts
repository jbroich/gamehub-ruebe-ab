import type { Riding } from "./riding.ts";

export const splitterRiding: Riding = {
  // Lets go of everything, because nobody told him not to.
  ride: {
    loopSeconds: 0.46,
    keys: [
      [
        0,
        {
          tilt: [0.12, 0, 0.14],
          chest: [0.05, 0.1, -0.1],
          leftArm: [
            [0.8, 0.6, 0.1],
            [0.4, 1, 0.1],
          ],
          rightArm: [
            [0.95, 0.1, -0.1],
            [0.7, 0.7, 0.2],
          ],
          leftFoot: [0.7, 0.15, 0.16, 0.25],
          rightFoot: [0.7, 0.15, 0.08, 0.1],
          crown: [-0.6, 0.2],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.23,
        {
          tilt: [-0.12, 0, -0.1],
          chest: [-0.08, -0.1, 0.1],
          leftArm: [
            [0.95, 0.2, -0.15],
            [0.75, 0.7, 0.1],
          ],
          rightArm: [
            [0.8, 0.65, 0.1],
            [0.35, 1, 0.2],
          ],
          leftFoot: [0.7, 0.15, 0.16, 0.25],
          rightFoot: [0.7, 0.15, 0.08, 0.1],
          crown: [0.5, -0.2],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Looks everywhere except ahead.
  drive: {
    loopSeconds: 1.2,
    keys: [
      [
        0,
        {
          tilt: [0.02, 0, 0.08],
          chest: [0.05, 0.3, 0],
          leftArm: [
            [0.35, -0.6, 0.7],
            [-0.3, 0.15, 1],
          ],
          rightArm: [
            [0.35, -0.6, 0.7],
            [-0.3, 0.15, 1],
          ],
          leftFoot: [0.22, 0.46, 0.85, -0.35],
          rightFoot: [0.22, 0.46, 0.78, -0.25],
          crown: [-0.3, 0.15],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.6,
        {
          tilt: [0.04, 0, -0.08],
          chest: [0.05, -0.3, 0],
          leftArm: [
            [0.35, -0.45, 0.7],
            [-0.3, 0.3, 1],
          ],
          rightArm: [
            [0.35, -0.75, 0.7],
            [-0.3, 0.05, 1],
          ],
          leftFoot: [0.22, 0.46, 0.85, -0.35],
          rightFoot: [0.22, 0.46, 0.78, -0.25],
          crown: [-0.3, -0.15],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Throws himself back until he almost lies in the boat.
  row: {
    keys: [
      [
        0,
        {
          tilt: [0.6, 0, 0],
          chest: [0.15, 0, 0],
          leftArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          rightArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          leftFoot: [0.22, 0.46, 0.85, -0.35],
          rightFoot: [0.22, 0.46, 0.78, -0.25],
          crown: [0.3, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.55,
        {
          tilt: [-0.03, 0, 0],
          chest: [0.05, 0, 0],
          leftArm: [
            [0.4, -0.55, 0.75],
            [-0.25, 0.05, 1],
          ],
          rightArm: [
            [0.4, -0.55, 0.75],
            [-0.25, 0.05, 1],
          ],
          leftFoot: [0.22, 0.46, 0.85, -0.35],
          rightFoot: [0.22, 0.46, 0.78, -0.25],
          crown: [-0.2, 0],
          expression: "STRAINED",
        },
      ],
      [
        1,
        {
          tilt: [-0.55, 0, 0],
          chest: [-0.1, 0, 0],
          leftArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          rightArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          leftFoot: [0.22, 0.46, 0.85, -0.35],
          rightFoot: [0.22, 0.46, 0.78, -0.25],
          crown: [-0.4, 0],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
};
