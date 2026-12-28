import type { LimbPose } from "../pose.ts";
import { holding, reaching, swungBack, thrownAhead, pushing } from "./arms.ts";
import type { Handling } from "./handling.ts";

/** One hand never leaves the lapel, unless something really happens. */
const onLapel: LimbPose = [
  [0.75, -0.65, -0.05],
  [-0.75, -0.45, 0.5],
];

export const baronHandling: Handling = {
  // One hand has to be enough. The other one has a coat to look after.
  brace: {
    loopSeconds: 2.6,
    keys: [
      [
        0,
        {
          hips: [0, -0.1, -0.06],
          tilt: [0.2, 0.1, 0],
          chest: [0.08, 0.2, 0],
          leftArm: pushing,
          rightArm: onLapel,
          leftFoot: [0.2, 0, 0.3, 0],
          rightFoot: [0.26, 0, -0.26, 0.45],
          coatTrail: 0.2,
          hasOpenHands: true,
          wrists: [-1, -2.9],
        },
      ],
      [
        1.3,
        {
          hips: [0, -0.12, -0.08],
          tilt: [0.23, 0.12, 0],
          chest: [0.08, 0.22, 0.02],
          leftArm: pushing,
          rightArm: onLapel,
          leftFoot: [0.2, 0, 0.3, 0],
          rightFoot: [0.26, 0, -0.26, 0.5],
          crown: [-0.12, 0.05],
          coatTrail: 0.3,
          hasOpenHands: true,
          wrists: [-1, -2.9],
        },
      ],
    ],
  },
  // Takes both hands, but only because he has to.
  ready: {
    loopSeconds: 2.4,
    keys: [
      [
        0,
        {
          hips: [0.02, -0.07, -0.02],
          tilt: [0.04, 0, 0.02],
          chest: [0.06, 0.05, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.2, 0, 0.1, 0.1],
          rightFoot: [0.27, 0, -0.12, 0.2],
          crown: [0.1, 0.05],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          expression: "STRAINED",
          coatTrail: 0.07,
        },
      ],
      [
        1.2,
        {
          hips: [-0.02, -0.12, 0.02],
          tilt: [0.04, 0, -0.02],
          chest: [0.08, -0.05, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.2, 0, 0.1, 0.2],
          rightFoot: [0.27, 0, -0.12, 0.1],
          crown: [-0.08, -0.05],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          expression: "STRAINED",
          coatTrail: 0.25,
        },
      ],
    ],
  },
  // At arm's length, because of the coat.
  carry: {
    loopSeconds: 2.8,
    keys: [
      [
        0,
        {
          hips: [0, -0.06, -0.05],
          tilt: [-0.04, 0, 0.02],
          chest: [-0.08, 0, 0],
          leftArm: holding,
          rightArm: holding,
          leftFoot: [0.2, 0, 0.12, 0],
          rightFoot: [0.27, 0, -0.08, 0.1],
          crown: [0.05, 0],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
          coatTrail: 0.25,
        },
      ],
      [
        1.4,
        {
          hips: [0, -0.09, -0.04],
          tilt: [-0.02, 0.05, -0.02],
          chest: [-0.04, 0.03, 0],
          leftArm: holding,
          rightArm: holding,
          leftFoot: [0.2, 0, 0.12, 0],
          rightFoot: [0.27, 0, -0.08, 0.2],
          crown: [-0.1, 0.04],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
          coatTrail: 0.07,
        },
      ],
    ],
  },
  // A flick, as if it was the tip for the waiter.
  throwOn: {
    keys: [
      [
        0,
        {
          hips: [0, -0.12, -0.1],
          tilt: [0.1, -0.16, 0],
          chest: [0.1, -0.16, 0],
          leftArm: swungBack,
          rightArm: swungBack,
          leftFoot: [0.2, 0, 0.16, 0],
          rightFoot: [0.27, 0, -0.14, 0.2],
          crown: [0.2, 0],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
          coatTrail: 0.07,
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.02, 0.16],
          tilt: [0.04, 0.1, 0],
          chest: [-0.1, 0.13, 0],
          leftArm: thrownAhead,
          rightArm: thrownAhead,
          leftFoot: [0.2, 0, 0.3, 0],
          rightFoot: [0.27, 0, -0.24, 0.6],
          crown: [0.2, 0],
          hasOpenHands: true,
          wrists: [-0.5, -1.6],
          expression: "STRAINED",
          coatTrail: 0.25,
        },
      ],
      [
        0.28,
        {
          hips: [0, -0.03, 0.18],
          tilt: [0.04, 0.11, 0],
          chest: [-0.08, 0.14, 0.03],
          leftArm: thrownAhead,
          rightArm: thrownAhead,
          leftFoot: [0.2, 0, 0.3, 0],
          rightFoot: [0.27, 0, -0.24, 0.65],
          crown: [-0.08, 0],
          hasOpenHands: true,
          wrists: [-0.9, -1.6],
          expression: "STRAINED",
          coatTrail: 0.25,
        },
      ],
      [
        0.55,
        {
          hips: [0, -0.06, 0.02],
          tilt: [0.03, 0, 0],
          chest: [0.04, 0, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.2, 0, 0.12, 0.1],
          rightFoot: [0.27, 0, -0.12, 0.15],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          coatTrail: 0.25,
        },
      ],
    ],
  },
};
