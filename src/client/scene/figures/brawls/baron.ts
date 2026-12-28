import type { LimbPose } from "../pose.ts";
import type { Brawl } from "./brawl.ts";

const behindBack: LimbPose = [
  [0.6, -0.85, -0.45],
  [-0.55, -0.65, -0.35],
];
/** Come here, says the hand, and I will not even take the other one out. */
const beckoning: LimbPose = [
  [0.4, -0.35, 0.85],
  [-0.05, 0.35, 0.95],
];
/** The sleeve of the coat, held up like a curtain. */
const curtain: LimbPose = [
  [0.45, 0.25, 0.85],
  [-0.85, 0.4, 0.25],
];

/** Boxes like other people order a drink. */
export const baronBrawl: Brawl = {
  guard: {
    loopSeconds: 2.2,
    keys: [
      [
        0,
        {
          hips: [0, -0.03, -0.02],
          tilt: [0, 0.2, 0],
          chest: [-0.06, 0.12, 0.03],
          leftArm: beckoning,
          rightArm: behindBack,
          leftFoot: [0.2, 0, 0.26, 0],
          rightFoot: [0.26, 0, -0.16, 0.15],
          hasOpenHands: true,
          wrists: [0.1, -0.2],
        },
      ],
      [
        0.7,
        {
          hips: [0.02, -0.04, 0],
          tilt: [0, 0.22, 0.02],
          chest: [-0.04, 0.14, 0.05],
          leftArm: beckoning,
          rightArm: behindBack,
          leftFoot: [0.2, 0, 0.26, 0],
          rightFoot: [0.26, 0, -0.16, 0.15],
          hasOpenHands: true,
          wrists: [1.2, -0.2],
        },
      ],
      [
        1.4,
        {
          hips: [0, -0.03, -0.02],
          tilt: [0, 0.18, -0.02],
          chest: [-0.08, 0.1, 0],
          leftArm: beckoning,
          rightArm: behindBack,
          leftFoot: [0.2, 0, 0.26, 0],
          rightFoot: [0.26, 0, -0.16, 0.15],
          hasOpenHands: true,
          wrists: [0, -0.2],
        },
      ],
    ],
  },
  block: {
    keys: [
      [
        0,
        {
          hips: [0, -0.05, -0.06],
          tilt: [0, 0.25, 0],
          chest: [0.1, 0.3, 0],
          leftArm: curtain,
          rightArm: behindBack,
          leftFoot: [0.2, 0, 0.2, 0],
          rightFoot: [0.28, 0, -0.22, 0.2],
          coatTrail: 0.4,
          expression: "STRAINED",
        },
      ],
      [
        0.14,
        {
          hips: [0, -0.08, -0.1],
          tilt: [0.03, 0.28, 0],
          chest: [0.14, 0.34, 0],
          leftArm: curtain,
          rightArm: behindBack,
          leftFoot: [0.2, 0, 0.2, 0],
          rightFoot: [0.28, 0, -0.22, 0.25],
          crown: [0.25, 0],
          coatTrail: 0.1,
          expression: "STRAINED",
        },
      ],
    ],
  },
  feint: {
    keys: [
      [
        0,
        {
          hips: [0, 0, -0.04],
          tilt: [0, -0.1, 0],
          chest: [-0.06, -0.2, -0.04],
          leftArm: [
            [0.35, 0.45, 0.85],
            [0.1, 0.7, 0.8],
          ],
          rightArm: behindBack,
          leftFoot: [0.22, 0, 0.16, 0],
          rightFoot: [0.26, 0, -0.1, 0.1],
          crown: [-0.25, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.3,
        {
          hips: [0, 0, -0.05],
          tilt: [0, -0.12, 0],
          chest: [-0.1, -0.24, -0.06],
          leftArm: [
            [0.3, 0.7, 0.75],
            [0.05, 0.9, 0.6],
          ],
          rightArm: behindBack,
          leftFoot: [0.22, 0, 0.16, 0],
          rightFoot: [0.26, 0, -0.1, 0.1],
          crown: [-0.1, 0.1],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
};
