import { holding, reaching, swungBack, thrownAhead, pushing } from "./arms.ts";
import type { Handling } from "./handling.ts";

export const zunderHandling: Handling = {
  // Pushes with his toes already running.
  brace: {
    loopSeconds: 0.7,
    keys: [
      [
        0,
        {
          hips: [0, -0.3, -0.2],
          tilt: [0.5, 0, 0],
          chest: [0.12, 0, 0],
          leftArm: pushing,
          rightArm: pushing,
          leftFoot: [0.3, 0, 0.3, 0.1],
          rightFoot: [0.34, 0, -0.5, 0.9],
          crown: [0.3, 0],
          hasOpenHands: true,
          wrists: [-1, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.35,
        {
          hips: [0, -0.24, -0.22],
          tilt: [0.46, 0, 0],
          chest: [0.16, 0, 0],
          leftArm: pushing,
          rightArm: pushing,
          leftFoot: [0.3, 0, 0.3, 0.3],
          rightFoot: [0.34, 0, -0.5, 1],
          crown: [-0.1, 0],
          hasOpenHands: true,
          wrists: [-1, -2.9],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Dances from one foot to the other until it arrives.
  ready: {
    loopSeconds: 0.6,
    keys: [
      [
        0,
        {
          hips: [0.02, -0.22, -0.02],
          tilt: [0.14, 0, 0.02],
          chest: [0.06, 0.05, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.34, 0, 0.1, 0.1],
          rightFoot: [0.38, 0, -0.12, 0.2],
          crown: [0.1, 0.05],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          expression: "STRAINED",
        },
      ],
      [
        0.3,
        {
          hips: [-0.02, -0.27, 0.02],
          tilt: [0.18, 0, -0.02],
          chest: [0.08, -0.05, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.34, 0, 0.1, 0.2],
          rightFoot: [0.38, 0, -0.12, 0.1],
          crown: [-0.08, -0.05],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Holds it like the head of somebody he does not like.
  carry: {
    loopSeconds: 0.7,
    keys: [
      [
        0,
        {
          hips: [0, -0.2, -0.05],
          tilt: [-0.04, 0, 0.02],
          chest: [-0.08, 0, 0],
          leftArm: holding,
          rightArm: holding,
          leftFoot: [0.34, 0, 0.12, 0],
          rightFoot: [0.38, 0, -0.08, 0.1],
          crown: [0.05, 0],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.35,
        {
          hips: [0, -0.23, -0.04],
          tilt: [-0.02, 0.05, -0.02],
          chest: [-0.04, 0.03, 0],
          leftArm: holding,
          rightArm: holding,
          leftFoot: [0.34, 0, 0.12, 0],
          rightFoot: [0.38, 0, -0.08, 0.2],
          crown: [-0.1, 0.04],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Puts his whole body behind it, as in every punch.
  throwOn: {
    keys: [
      [
        0,
        {
          hips: [0, -0.27, -0.1],
          tilt: [0.1, -0.28, 0],
          chest: [0.1, -0.28, 0],
          leftArm: swungBack,
          rightArm: swungBack,
          leftFoot: [0.34, 0, 0.16, 0],
          rightFoot: [0.38, 0, -0.14, 0.2],
          crown: [0.2, 0],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.07, 0.16],
          tilt: [0.16, 0.17, 0],
          chest: [-0.1, 0.22, 0],
          leftArm: thrownAhead,
          rightArm: thrownAhead,
          leftFoot: [0.34, 0, 0.3, 0],
          rightFoot: [0.38, 0, -0.24, 0.6],
          crown: [0.6, 0],
          hasOpenHands: true,
          wrists: [-0.5, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.28,
        {
          hips: [0, -0.09, 0.18],
          tilt: [0.18, 0.2, 0],
          chest: [-0.08, 0.25, 0.03],
          leftArm: thrownAhead,
          rightArm: thrownAhead,
          leftFoot: [0.34, 0, 0.3, 0],
          rightFoot: [0.38, 0, -0.24, 0.65],
          crown: [-0.24, 0],
          hasOpenHands: true,
          wrists: [-0.9, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.55,
        {
          hips: [0, -0.18, 0.02],
          tilt: [0.1, 0, 0],
          chest: [0.04, 0, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.34, 0, 0.12, 0.1],
          rightFoot: [0.38, 0, -0.12, 0.15],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
        },
      ],
    ],
  },
};
