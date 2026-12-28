import type { Riding } from "./riding.ts";

export const zunderRiding: Riding = {
  // Rodeo, and one fist is free for whoever comes close.
  ride: {
    loopSeconds: 0.48,
    keys: [
      [
        0,
        {
          tilt: [0.2, 0, 0.06],
          chest: [0.1, 0.12, 0],
          leftArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          rightArm: [
            [0.85, 0.55, 0.1],
            [0.15, 1, 0.25],
          ],
          leftFoot: [0.69, 0.16, 0.16, 0.25],
          rightFoot: [0.69, 0.16, 0.08, 0.1],
          crown: [-0.4, 0.1],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.24,
        {
          tilt: [0.05, 0, -0.05],
          chest: [-0.05, -0.12, 0],
          leftArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          rightArm: [
            [0.9, 0.4, -0.15],
            [0.45, 0.95, -0.1],
          ],
          leftFoot: [0.69, 0.16, 0.16, 0.25],
          rightFoot: [0.69, 0.16, 0.08, 0.1],
          crown: [0.3, -0.1],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Bends over the wheel, because that makes it faster.
  drive: {
    loopSeconds: 0.8,
    keys: [
      [
        0,
        {
          tilt: [0.16, 0, 0.03],
          chest: [0.16, 0.05, 0],
          leftArm: [
            [0.35, -0.6, 0.7],
            [-0.3, 0.15, 1],
          ],
          rightArm: [
            [0.35, -0.6, 0.7],
            [-0.3, 0.15, 1],
          ],
          leftFoot: [0.25, 0.44, 0.78, -0.35],
          rightFoot: [0.25, 0.44, 0.72, -0.25],
          crown: [-0.15, 0.05],
          expression: "STRAINED",
        },
      ],
      [
        0.4,
        {
          tilt: [0.14, 0, -0.03],
          chest: [0.18, -0.05, 0],
          leftArm: [
            [0.35, -0.5, 0.7],
            [-0.3, 0.25, 1],
          ],
          rightArm: [
            [0.35, -0.7, 0.7],
            [-0.3, 0.05, 1],
          ],
          leftFoot: [0.25, 0.44, 0.78, -0.35],
          rightFoot: [0.25, 0.44, 0.72, -0.25],
          crown: [-0.1, -0.05],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Every stroke is a punch in the other direction.
  row: {
    keys: [
      [
        0,
        {
          tilt: [0.5, 0, 0],
          chest: [0.15, 0, 0],
          leftArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          rightArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          leftFoot: [0.25, 0.44, 0.78, -0.35],
          rightFoot: [0.25, 0.44, 0.72, -0.25],
          crown: [0.3, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.55,
        {
          tilt: [0.03, 0, 0],
          chest: [0.05, 0, 0],
          leftArm: [
            [0.4, -0.55, 0.75],
            [-0.25, 0.05, 1],
          ],
          rightArm: [
            [0.4, -0.55, 0.75],
            [-0.25, 0.05, 1],
          ],
          leftFoot: [0.25, 0.44, 0.78, -0.35],
          rightFoot: [0.25, 0.44, 0.72, -0.25],
          crown: [-0.2, 0],
          expression: "STRAINED",
        },
      ],
      [
        1,
        {
          tilt: [-0.35, 0, 0],
          chest: [-0.1, 0, 0],
          leftArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          rightArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          leftFoot: [0.25, 0.44, 0.78, -0.35],
          rightFoot: [0.25, 0.44, 0.72, -0.25],
          crown: [-0.4, 0],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
};
