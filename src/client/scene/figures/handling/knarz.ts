import { holding, reaching, swungBack, thrownAhead, pushing } from "./arms.ts";
import type { Handling } from "./handling.ts";

export const knarzHandling: Handling = {
  // Leans against it like a wall that has made up its mind.
  brace: {
    loopSeconds: 1.8,
    keys: [
      [
        0,
        {
          hips: [0, -0.12, -0.1],
          tilt: [0.34, 0, 0],
          chest: [0.14, 0, 0],
          leftArm: pushing,
          rightArm: pushing,
          leftFoot: [0.44, 0, 0.26, 0],
          rightFoot: [0.46, 0, -0.34, 0.45],
          crown: [0.2, 0],
          hasOpenHands: true,
          wrists: [-1, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.9,
        {
          hips: [0.03, -0.15, -0.13],
          tilt: [0.38, 0, 0.03],
          chest: [0.16, 0.04, 0],
          leftArm: pushing,
          rightArm: pushing,
          leftFoot: [0.44, 0, 0.26, 0],
          rightFoot: [0.46, 0, -0.34, 0.55],
          crown: [0.05, 0.05],
          hasOpenHands: true,
          wrists: [-1, -2.9],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Opens his arms like a gate.
  ready: {
    loopSeconds: 1.6,
    keys: [
      [
        0,
        {
          hips: [0.02, -0.1, -0.02],
          tilt: [0.07, 0, 0.02],
          chest: [0.06, 0.05, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.44, 0, 0.1, 0.1],
          rightFoot: [0.46, 0, -0.12, 0.2],
          crown: [0.1, 0.05],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          expression: "STRAINED",
        },
      ],
      [
        0.8,
        {
          hips: [-0.02, -0.15, 0.02],
          tilt: [0.09, 0, -0.02],
          chest: [0.08, -0.05, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.44, 0, 0.1, 0.2],
          rightFoot: [0.46, 0, -0.12, 0.1],
          crown: [-0.08, -0.05],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Whatever it is, it looks small in there.
  carry: {
    loopSeconds: 2.4,
    keys: [
      [
        0,
        {
          hips: [0, -0.09, -0.05],
          tilt: [-0.04, 0, 0.02],
          chest: [-0.08, 0, 0],
          leftArm: holding,
          rightArm: holding,
          leftFoot: [0.44, 0, 0.12, 0],
          rightFoot: [0.46, 0, -0.08, 0.1],
          crown: [0.05, 0],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        1.2,
        {
          hips: [0, -0.12, -0.04],
          tilt: [-0.02, 0.05, -0.02],
          chest: [-0.04, 0.03, 0],
          leftArm: holding,
          rightArm: holding,
          leftFoot: [0.44, 0, 0.12, 0],
          rightFoot: [0.46, 0, -0.08, 0.2],
          crown: [-0.1, 0.04],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Does not throw things. He gets rid of them.
  throwOn: {
    keys: [
      [
        0,
        {
          hips: [0, -0.15, -0.1],
          tilt: [0.1, -0.12, 0],
          chest: [0.1, -0.12, 0],
          leftArm: swungBack,
          rightArm: swungBack,
          leftFoot: [0.44, 0, 0.16, 0],
          rightFoot: [0.46, 0, -0.14, 0.2],
          crown: [0.2, 0],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.03, 0.16],
          tilt: [0.08, 0.07, 0],
          chest: [-0.1, 0.1, 0],
          leftArm: thrownAhead,
          rightArm: thrownAhead,
          leftFoot: [0.44, 0, 0.3, 0],
          rightFoot: [0.46, 0, -0.24, 0.6],
          crown: [0.3, 0],
          hasOpenHands: true,
          wrists: [-0.5, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.28,
        {
          hips: [0, -0.04, 0.18],
          tilt: [0.09, 0.08, 0],
          chest: [-0.08, 0.11, 0.03],
          leftArm: thrownAhead,
          rightArm: thrownAhead,
          leftFoot: [0.44, 0, 0.3, 0],
          rightFoot: [0.46, 0, -0.24, 0.65],
          crown: [-0.12, 0],
          hasOpenHands: true,
          wrists: [-0.9, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.55,
        {
          hips: [0, -0.08, 0.02],
          tilt: [0.05, 0, 0],
          chest: [0.04, 0, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.44, 0, 0.12, 0.1],
          rightFoot: [0.46, 0, -0.12, 0.15],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
        },
      ],
    ],
  },
};
