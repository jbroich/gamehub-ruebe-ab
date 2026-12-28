import type { LimbPose } from "../pose.ts";
import { holding, reaching, swungBack, thrownAhead, pushing } from "./arms.ts";
import type { Handling } from "./handling.ts";

/** As far away from the perm as such a short arm gets. */
const swinging: LimbPose = [
  [0.95, 0.1, 0.15],
  [0.8, 0.15, 0.4],
];

export const lockeHandling: Handling = {
  // Pushes like a shopping cart in front of the last bargain.
  brace: {
    loopSeconds: 2,
    keys: [
      [
        0,
        {
          hips: [0, -0.1, -0.06],
          tilt: [0.26, -0.08, 0],
          chest: [0.1, -0.2, 0],
          leftArm: swinging,
          rightArm: pushing,
          leftFoot: [0.24, 0, 0.2, 0],
          rightFoot: [0.26, 0, -0.24, 0.45],
          pendulum: [-0.15, 0],
          expression: "STRAINED",
        },
      ],
      [
        1,
        {
          hips: [0, -0.12, -0.08],
          tilt: [0.29, -0.1, 0],
          chest: [0.12, -0.24, 0],
          leftArm: swinging,
          rightArm: pushing,
          leftFoot: [0.24, 0, 0.2, 0],
          rightFoot: [0.26, 0, -0.24, 0.55],
          crown: [0.15, 0],
          pendulum: [0.15, 0],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Waits as if it was for change.
  ready: {
    loopSeconds: 2,
    keys: [
      [
        0,
        {
          hips: [0.02, -0.08, -0.02],
          tilt: [0.08, 0, 0.02],
          chest: [0.06, 0.05, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.24, 0, 0.1, 0.1],
          rightFoot: [0.26, 0, -0.12, 0.2],
          crown: [0.1, 0.05],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          expression: "STRAINED",
          pendulum: [-0.1, 0],
        },
      ],
      [
        1,
        {
          hips: [-0.02, -0.13, 0.02],
          tilt: [0.11, 0, -0.02],
          chest: [0.08, -0.05, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.24, 0, 0.1, 0.2],
          rightFoot: [0.26, 0, -0.12, 0.1],
          crown: [-0.08, -0.05],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          expression: "STRAINED",
          pendulum: [0.1, 0],
        },
      ],
    ],
  },
  // As if it was a grandchild that needs a bath.
  carry: {
    loopSeconds: 2.2,
    keys: [
      [
        0,
        {
          hips: [0, -0.07, -0.05],
          tilt: [-0.04, 0, 0.02],
          chest: [-0.08, 0, 0],
          leftArm: holding,
          rightArm: holding,
          leftFoot: [0.24, 0, 0.12, 0],
          rightFoot: [0.26, 0, -0.08, 0.1],
          crown: [0.05, 0],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
          pendulum: [0.12, 0],
        },
      ],
      [
        1.1,
        {
          hips: [0, -0.1, -0.04],
          tilt: [-0.02, 0.05, -0.02],
          chest: [-0.04, 0.03, 0],
          leftArm: holding,
          rightArm: holding,
          leftFoot: [0.24, 0, 0.12, 0],
          rightFoot: [0.26, 0, -0.08, 0.2],
          crown: [-0.1, 0.04],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
          pendulum: [-0.08, 0],
        },
      ],
    ],
  },
  // The handbag flies along, but only as far as its strap.
  throwOn: {
    keys: [
      [
        0,
        {
          hips: [0, -0.13, -0.1],
          tilt: [0.1, -0.2, 0],
          chest: [0.1, -0.2, 0],
          leftArm: swungBack,
          rightArm: swungBack,
          leftFoot: [0.24, 0, 0.16, 0],
          rightFoot: [0.26, 0, -0.14, 0.2],
          crown: [0.2, 0],
          hasOpenHands: true,
          wrists: [0, -1.6],
          expression: "STRAINED",
          pendulum: [-0.5, 0],
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.02, 0.16],
          tilt: [0.1, 0.12, 0],
          chest: [-0.1, 0.16, 0],
          leftArm: thrownAhead,
          rightArm: thrownAhead,
          leftFoot: [0.24, 0, 0.3, 0],
          rightFoot: [0.26, 0, -0.24, 0.6],
          crown: [0.25, 0],
          hasOpenHands: true,
          wrists: [-0.5, -1.6],
          expression: "STRAINED",
          pendulum: [1, 0],
        },
      ],
      [
        0.28,
        {
          hips: [0, -0.03, 0.18],
          tilt: [0.11, 0.14, 0],
          chest: [-0.08, 0.18, 0.03],
          leftArm: thrownAhead,
          rightArm: thrownAhead,
          leftFoot: [0.24, 0, 0.3, 0],
          rightFoot: [0.26, 0, -0.24, 0.65],
          crown: [-0.1, 0],
          hasOpenHands: true,
          wrists: [-0.9, -1.6],
          expression: "STRAINED",
          pendulum: [1.1, 0],
        },
      ],
      [
        0.55,
        {
          hips: [0, -0.06, 0.02],
          tilt: [0.06, 0, 0],
          chest: [0.04, 0, 0],
          leftArm: reaching,
          rightArm: reaching,
          leftFoot: [0.24, 0, 0.12, 0.1],
          rightFoot: [0.26, 0, -0.12, 0.15],
          hasOpenHands: true,
          wrists: [-0.3, -1.2],
          pendulum: [0.05, 0],
        },
      ],
    ],
  },
};
