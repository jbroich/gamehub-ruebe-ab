import { holding, reaching, swungBack, thrownAhead, pushing } from "./arms.ts";
import type { Handling } from "./handling.ts";

export const splitterHandling: Handling = {
  // Folds in the middle, because everything about him is too long for this.
  brace: {
    loopSeconds: 1.2,
    keys: [
      [
        0,
        {
          hips: [0, -0.34, -0.36],
          tilt: [0.62, 0, 0],
          chest: [0.2, 0.05, 0],
          leftArm: pushing,
          rightArm: pushing,
          leftFoot: [0.22, 0, 0.34, 0],
          rightFoot: [0.26, 0, -0.62, 0.9],
          crown: [0.4, 0],
          hasOpenHands: true,
          wrists: [-1, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.6,
        {
          hips: [0.04, -0.38, -0.38],
          tilt: [0.66, 0, 0.04],
          chest: [0.24, -0.05, 0],
          leftArm: pushing,
          rightArm: pushing,
          leftFoot: [0.22, 0, 0.34, 0],
          rightFoot: [0.26, 0, -0.62, 1],
          crown: [-0.2, 0.1],
          hasOpenHands: true,
          wrists: [-1, -2.9],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // All arms, and none of them where it should be.
  ready: {
    loopSeconds: 1.1,
    keys: [
      [
        0,
        {
          hips: [0.02, -0.26, -0.02],
          tilt: [0.21, 0, 0.02],
          chest: [0.06, 0.05, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.22, 0, 0.1, 0.1],
          rightFoot: [0.28, 0, -0.12, 0.2],
          crown: [0.1, 0.05],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          expression: "STRAINED",
        },
      ],
      [
        0.55,
        {
          hips: [-0.02, -0.31, 0.02],
          tilt: [0.27, 0, -0.02],
          chest: [0.08, -0.05, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.22, 0, 0.1, 0.2],
          rightFoot: [0.28, 0, -0.12, 0.1],
          crown: [-0.08, -0.05],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Bends around it, so that nothing gets out.
  carry: {
    loopSeconds: 1.4,
    keys: [
      [
        0,
        {
          hips: [0, -0.23, -0.05],
          tilt: [-0.04, 0, 0.02],
          chest: [-0.08, 0, 0],
          leftArm: holding,
          rightArm: holding,
          leftFoot: [0.22, 0, 0.12, 0],
          rightFoot: [0.28, 0, -0.08, 0.1],
          crown: [0.05, 0],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.7,
        {
          hips: [0, -0.26, -0.04],
          tilt: [-0.02, 0.05, -0.02],
          chest: [-0.04, 0.03, 0],
          leftArm: holding,
          rightArm: holding,
          leftFoot: [0.22, 0, 0.12, 0],
          rightFoot: [0.28, 0, -0.08, 0.2],
          crown: [-0.1, 0.04],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Unfolds from the boots to the leaves.
  throwOn: {
    keys: [
      [
        0,
        {
          hips: [0, -0.31, -0.1],
          tilt: [0.1, -0.2, 0],
          chest: [0.1, -0.2, 0],
          leftArm: swungBack,
          rightArm: swungBack,
          leftFoot: [0.22, 0, 0.16, 0],
          rightFoot: [0.28, 0, -0.14, 0.2],
          crown: [0.2, 0],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.08, 0.16],
          tilt: [0.24, 0.12, 0],
          chest: [-0.1, 0.16, 0],
          leftArm: thrownAhead,
          rightArm: thrownAhead,
          leftFoot: [0.22, 0, 0.3, 0],
          rightFoot: [0.28, 0, -0.24, 0.6],
          crown: [0.8, 0],
          hasOpenHands: true,
          wrists: [-0.5, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.28,
        {
          hips: [0, -0.1, 0.18],
          tilt: [0.27, 0.14, 0],
          chest: [-0.08, 0.18, 0.03],
          leftArm: thrownAhead,
          rightArm: thrownAhead,
          leftFoot: [0.22, 0, 0.3, 0],
          rightFoot: [0.28, 0, -0.24, 0.65],
          crown: [-0.32, 0],
          hasOpenHands: true,
          wrists: [-0.9, -1.6],
          expression: "STRAINED",
        },
      ],
      [
        0.55,
        {
          hips: [0, -0.21, 0.02],
          tilt: [0.15, 0, 0],
          chest: [0.04, 0, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.22, 0, 0.12, 0.1],
          rightFoot: [0.28, 0, -0.12, 0.15],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
        },
      ],
    ],
  },
};
