import { splitterBrawl } from "../brawls/splitter.ts";
import { splitterRiding } from "../rides/splitter.ts";
import { splitterRoll } from "../rolls/splitter.ts";
import { splitterHandling } from "../handling/splitter.ts";
import { splitterFinale } from "../finales/splitter.ts";
import { splitterHaul } from "../hauls/splitter.ts";
import { splitterTugging } from "../tugging/splitter.ts";
import type { LimbPose } from "../pose.ts";
import { splitterReach } from "../reaches/splitter.ts";
import { splitterSaw } from "../saws/splitter.ts";
import { splitterSneak } from "../sneaks/splitter.ts";
import type { Temperament } from "../temperament.ts";

const leftRest: LimbPose = [
  [0.7, -0.75, -0.1],
  [0.45, 0.75, 0.4],
];
const rightRest: LimbPose = [
  [0.75, -0.7, 0],
  [-0.35, -0.9, 0.3],
];
const dangling: LimbPose = [
  [0.3, -0.95, 0.25],
  [0.05, -1, 0.1],
];

/**
 * Splitter moves like a badly cut film. The legs are far ahead before the rest of
 * him has noticed, and no arm ever does what the other one does. But no hand may
 * get from one end to the other within a single frame, or it looks like a mistake.
 */
export const splitterTemperament: Temperament = {
  walk: {
    speed: 2.1,
    stride: 2.1,
    contact: 0.58,
    reach: 0.52,
    heelStrike: 0.4,
    pushOff: 0.7,
    lift: 0.2,
    kick: 0.12,
    width: 0.17,
    toesOut: 0.35,
    kneeOut: 0.45,
    crouch: 0.03,
    bounce: -0.05,
    stomp: 0.75,
    sway: 0.05,
    roll: 0.07,
    hipTwist: 0.22,
    chestTwist: 0.16,
    lean: 0.02,
    chestLean: 0.16,
    nod: 0.1,
    squash: 0,
    armJerk: 0.4,
    armDelay: 0.1,
    fistTurn: -1.2,
    crownTrail: 0.1,
    crownWhip: 0.4,
    coatTrail: 0,
    leftArm: {
      front: [
        [0.6, -0.7, 0.45],
        [0.3, 0.7, 0.6],
      ],
      back: [
        [0.75, -0.75, -0.35],
        [0.5, 0.35, 0.2],
      ],
    },
    rightArm: {
      front: [
        [0.55, -0.75, 0.5],
        [-0.3, -0.35, 0.9],
      ],
      back: [
        [0.7, -0.65, -0.5],
        [0.1, -0.95, -0.1],
      ],
    },
  },
  run: {
    speed: 5,
    stride: 3.9,
    contact: 0.33,
    reach: 0.55,
    heelStrike: 0.35,
    pushOff: 0.95,
    lift: 0.26,
    kick: 0.24,
    width: 0.12,
    toesOut: 0.15,
    kneeOut: 0.3,
    crouch: 0.13,
    bounce: 0.09,
    stomp: 0.55,
    sway: 0.04,
    roll: 0.08,
    hipTwist: 0.26,
    chestTwist: 0.18,
    lean: 0.16,
    chestLean: 0.24,
    nod: 0.13,
    squash: 0,
    armJerk: 0.4,
    armDelay: 0.06,
    fistTurn: -1.2,
    crownTrail: 0.55,
    crownWhip: 0.5,
    coatTrail: 0,
    leftArm: {
      front: [
        [0.55, 0.1, 0.8],
        [0.3, 0.9, 0.4],
      ],
      back: [
        [0.6, -0.6, -0.6],
        [0.35, 0.3, -0.45],
      ],
    },
    rightArm: {
      front: [
        [0.6, -0.35, 0.75],
        [-0.1, 0.05, 0.97],
      ],
      back: [
        [0.65, -0.4, -0.65],
        [0.35, -0.9, -0.1],
      ],
    },
  },
  brawl: splitterBrawl,
  riding: splitterRiding,
  sneak: splitterSneak,
  tugging: splitterTugging,
  breath: { depth: 0.012, seconds: 1.5 },
  landing: { depth: 0.26, seconds: 0.055, squash: 0 },
  // Twitches, looks over his shoulder, and twitches again.
  habits: {
    loopSeconds: 8,
    keys: [
      [0, {}],
      [1.3, {}],
      [
        1.38,
        {
          chest: [-0.03, 0.22, 0.1],
          crown: [-0.2, -0.3],
          leftArm: [
            [0.75, -0.65, -0.1],
            [0.35, 0.85, 0.35],
          ],
        },
      ],
      [1.75, { chest: [0, 0.18, 0.05], crown: [0.1, 0.1] }],
      [1.85, { chest: [0.04, -0.12, -0.04], crown: [0.1, 0.25] }],
      [2.3, {}],
      [3.6, {}],
      [
        3.75,
        {
          hips: [-0.06, -0.04, 0],
          tilt: [0.03, -0.12, -0.03],
          chest: [0.1, -0.5, -0.05],
          crown: [0.1, 0.4],
        },
      ],
      [
        4.7,
        {
          hips: [-0.06, -0.05, 0],
          tilt: [0.03, -0.12, -0.03],
          chest: [0.14, -0.55, -0.05],
        },
      ],
      [
        4.85,
        {
          hips: [0.04, -0.05, 0],
          tilt: [0, 0.1, 0.03],
          chest: [0.12, 0.4, 0.05],
          crown: [0.1, -0.45],
          rightArm: [
            [0.75, -0.65, 0.2],
            [-0.25, 0.1, 0.95],
          ],
        },
      ],
      [
        5.6,
        {
          hips: [0.04, -0.05, 0],
          tilt: [0, 0.1, 0.03],
          chest: [0.12, 0.42, 0.05],
          rightArm: [
            [0.75, -0.65, 0.2],
            [-0.25, 0.1, 0.95],
          ],
        },
      ],
      [5.8, {}],
      [6.7, {}],
      [6.76, { chest: [-0.05, 0, -0.12], crown: [-0.2, 0.3] }],
      [6.9, { chest: [0.02, 0, 0.05], crown: [0.15, -0.2] }],
      [7.1, {}],
    ],
  },
  jump: {
    keys: [
      [-0.12, {}],
      [
        -0.04,
        {
          hips: [0, -0.38, -0.05],
          tilt: [0.25, 0, 0],
          chest: [0.28, 0, 0],
          leftArm: [
            [0.6, -0.5, -0.7],
            [0.3, 0.1, -0.6],
          ],
          rightArm: [
            [0.6, -0.5, -0.7],
            [0.3, -0.3, -0.6],
          ],
          expression: "STRAINED",
        },
      ],
      [
        0.05,
        {
          tilt: [0.1, 0, 0],
          chest: [-0.12, 0, 0],
          leftArm: [
            [0.6, 0.6, 0.6],
            [0.2, 1, 0.3],
          ],
          rightArm: [
            [0.85, 0.1, 0.4],
            [0.3, 0.8, 0.5],
          ],
          leftFoot: [0.14, 0.05, -0.5, 1.05],
          rightFoot: [0.2, 0.45, 0.3, 0.2],
          crown: [0.7, 0],
          looseFeet: 0.3,
          expression: "STRAINED",
        },
      ],
      [
        0.26,
        {
          tilt: [0.05, 0, 0.05],
          chest: [0.05, 0.1, -0.05],
          leftArm: [
            [0.7, 0.75, 0.15],
            [0.35, 1, 0.1],
          ],
          rightArm: [
            [0.9, 0.35, -0.1],
            [0.6, 0.8, 0.1],
          ],
          leftFoot: [0.22, 0.22, -0.72, 0.95],
          rightFoot: [0.28, 0.3, 0.72, -0.4],
          crown: [0, 0.1],
          looseFeet: 0.5,
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.567,
        {
          hips: [0, -0.04, 0],
          tilt: [0, 0, 0],
          chest: [0.12, 0, 0],
          leftArm: [
            [0.9, 0.45, 0],
            [0.75, 0.6, 0.2],
          ],
          rightArm: [
            [0.9, 0.3, 0],
            [0.75, 0.55, 0.2],
          ],
          leftFoot: [0.24, 0, -0.1, 0.35],
          rightFoot: [0.26, 0, 0.18, -0.15],
          crown: [-0.8, 0],
          hasOpenHands: true,
          expression: "STRAINED",
        },
      ],
    ],
  },
  stagger: {
    keys: [
      [
        0,
        {
          chest: [0.42, -0.1, 0],
          leftArm: [
            [0.3, -0.3, 0.95],
            [0.1, 0, 1],
          ],
          rightArm: [
            [0.3, -0.4, 0.95],
            [0.1, -0.1, 1],
          ],
          leftFoot: [0.2, 0.06, 0.1, -0.2],
          rightFoot: [0.22, 0, 0.42, -0.45],
          crown: [1, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.11,
        {
          hips: [0, -0.08, 0],
          chest: [-0.28, 0.25, -0.14],
          leftArm: [
            [0.9, 0.5, 0.1],
            [0.8, 0.6, -0.1],
          ],
          rightArm: [
            [0.9, -0.15, 0.5],
            [0.6, 0.5, 0.6],
          ],
          leftFoot: [0.22, 0, 0.32, -0.4],
          rightFoot: [0.34, 0.32, -0.25, 0.4],
          crown: [-0.9, -0.3],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.24,
        {
          hips: [-0.06, -0.26, 0],
          chest: [0.12, -0.3, 0.16],
          leftArm: [
            [0.9, -0.2, -0.35],
            [0.8, 0.45, -0.1],
          ],
          rightArm: [
            [0.8, 0.65, 0.1],
            [0.7, 0.75, -0.1],
          ],
          leftFoot: [0.24, 0.25, -0.05, 0.5],
          rightFoot: [0.44, 0, -0.48, 0.5],
          crown: [0.6, 0.4],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.42,
        {
          hips: [0, -0.22, 0],
          tilt: [0.08, 0, 0],
          chest: [0.28, 0, 0],
          leftArm: [
            [0.8, -0.45, 0.25],
            [0.6, 0.2, 0.6],
          ],
          rightArm: [
            [0.8, -0.45, 0.25],
            [0.3, -0.6, 0.6],
          ],
          leftFoot: [0.34, 0, 0.2, 0],
          rightFoot: [0.4, 0, -0.3, 0.4],
          crown: [0.3, 0],
          expression: "HIT",
        },
      ],
    ],
  },
  // Throws himself behind both hands and almost falls over them.
  shove: {
    keys: [
      [
        0,
        {
          hips: [0, -0.08, -0.08],
          chest: [-0.2, 0, 0],
          leftArm: [
            [0.8, -0.35, -0.2],
            [-0.1, 0.4, 0.95],
          ],
          rightArm: [
            [0.8, -0.5, -0.2],
            [-0.1, 0.2, 0.95],
          ],
          hasOpenHands: true,
          wrists: [-0.7, -2.9],
          crown: [-0.4, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.07,
        {
          hips: [0, -0.32, 0.34],
          tilt: [0.32, 0.12, 0],
          chest: [0.3, 0, 0],
          leftArm: [
            [0.3, 0.3, 1],
            [-0.1, 0.3, 1],
          ],
          rightArm: [
            [0.3, 0.15, 1],
            [-0.1, 0.25, 1],
          ],
          leftFoot: [0.16, 0, 0.66, 0],
          rightFoot: [0.2, 0, -0.5, 1],
          crown: [1, 0],
          hasOpenHands: true,
          wrists: [-1.1, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.19,
        {
          hips: [0, -0.34, 0.38],
          tilt: [0.36, 0.1, 0],
          chest: [0.36, 0.05, 0],
          leftArm: [
            [0.35, 0.35, 1],
            [-0.05, 0.3, 1],
          ],
          rightArm: [
            [0.35, 0.2, 1],
            [-0.05, 0.25, 1],
          ],
          leftFoot: [0.16, 0, 0.66, 0],
          rightFoot: [0.2, 0.08, -0.52, 1.1],
          crown: [-0.4, 0],
          hasOpenHands: true,
          wrists: [-1.1, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.45,
        {
          hips: [0, -0.08, 0.06],
          tilt: [0.05, 0, 0],
          chest: [0.08, 0, 0],
          leftArm: leftRest,
          rightArm: rightRest,
          leftFoot: [0.26, 0, 0.22, 0],
          rightFoot: [0.3, 0, -0.12, 0.2],
        },
      ],
    ],
  },
  // Kicks and grabs in all directions at once.
  fall: {
    loopSeconds: 0.44,
    keys: [
      [
        0,
        {
          tilt: [-0.4, 0, 0.18],
          chest: [-0.12, 0.25, 0],
          leftArm: [
            [0.65, 0.85, 0],
            [0.5, 0.9, 0.2],
          ],
          rightArm: [
            [0.95, -0.1, 0.4],
            [0.8, 0.5, 0.4],
          ],
          leftFoot: [0.26, 0.6, 0.62, -0.4],
          rightFoot: [0.24, 0.15, -0.55, 0.9],
          crown: [-0.9, 0.3],
          looseFeet: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.22,
        {
          tilt: [-0.5, 0, -0.18],
          chest: [-0.12, -0.25, 0],
          leftArm: [
            [0.95, -0.1, 0.4],
            [0.8, 0.5, 0.4],
          ],
          rightArm: [
            [0.65, 0.85, 0],
            [0.5, 0.9, 0.2],
          ],
          leftFoot: [0.24, 0.15, -0.55, 0.9],
          rightFoot: [0.26, 0.6, 0.62, -0.4],
          crown: [-0.9, -0.3],
          looseFeet: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
  // Throws his leaves back and forth to music nobody else can hear.
  cheer: {
    loopSeconds: 0.9,
    keys: [
      [
        0,
        {
          hips: [0.04, -0.06, 0],
          tilt: [-0.05, 0, 0.04],
          chest: [-0.25, 0.1, 0],
          leftArm: [
            [0.6, 0.85, 0.1],
            [0.3, 1, 0],
          ],
          rightArm: [
            [0.75, 0.6, 0.15],
            [0.1, 1, 0.1],
          ],
          crown: [0.1, 0],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.2,
        {
          hips: [0, -0.24, -0.06],
          tilt: [0.2, 0, 0],
          chest: [0.42, 0, 0],
          leftArm: [
            [0.75, 0.5, 0.3],
            [0.3, 0.9, 0.5],
          ],
          rightArm: [
            [0.8, 0.35, 0.3],
            [0.2, 0.9, 0.5],
          ],
          leftFoot: [0.3, 0, 0.1, 0],
          rightFoot: [0.34, 0, -0.02, 0.4],
          crown: [-0.6, 0],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.45,
        {
          hips: [-0.04, -0.06, 0],
          tilt: [-0.05, 0, -0.04],
          chest: [-0.25, -0.1, 0],
          leftArm: [
            [0.75, 0.6, 0.15],
            [0.1, 1, 0.1],
          ],
          rightArm: [
            [0.6, 0.85, 0.1],
            [0.3, 1, 0],
          ],
          crown: [0.7, 0],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.65,
        {
          hips: [0, -0.24, -0.06],
          tilt: [0.2, 0, 0],
          chest: [0.42, 0, 0],
          leftArm: [
            [0.8, 0.35, 0.3],
            [0.2, 0.9, 0.5],
          ],
          rightArm: [
            [0.75, 0.5, 0.3],
            [0.3, 0.9, 0.5],
          ],
          leftFoot: [0.3, 0, 0.1, 0.4],
          rightFoot: [0.34, 0, -0.02, 0],
          crown: [-0.6, 0],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Folds up in the middle and lets everything hang, leaves included.
  sulk: {
    loopSeconds: 3.6,
    keys: [
      [
        0,
        {
          hips: [0, -0.24, -0.1],
          tilt: [0.28, 0.08, 0.03],
          chest: [0.42, 0.06, 0.04],
          leftArm: dangling,
          rightArm: dangling,
          crown: [0.9, 0.1],
          hasOpenHands: true,
          expression: "SULKING",
        },
      ],
      [
        1.6,
        {
          hips: [0, -0.28, -0.1],
          tilt: [0.32, 0.02, -0.02],
          chest: [0.46, 0, -0.03],
          leftArm: [
            [0.3, -0.95, 0.35],
            [0.05, -1, 0.25],
          ],
          rightArm: [
            [0.3, -0.95, 0.15],
            [0.05, -1, 0],
          ],
          crown: [1, -0.1],
          hasOpenHands: true,
          expression: "SULKING",
        },
      ],
      [
        1.75,
        {
          hips: [0, -0.22, -0.08],
          tilt: [0.24, 0.02, -0.02],
          chest: [0.34, -0.12, -0.08],
          leftArm: [
            [0.4, -0.95, 0.1],
            [0.1, -1, 0],
          ],
          rightArm: dangling,
          crown: [0.6, 0.3],
          hasOpenHands: true,
          expression: "SULKING",
        },
      ],
      [
        2.1,
        {
          hips: [0, -0.26, -0.1],
          tilt: [0.3, 0.04, 0],
          chest: [0.42, -0.05, 0],
          leftArm: dangling,
          rightArm: dangling,
          crown: [0.95, 0],
          hasOpenHands: true,
          expression: "SULKING",
        },
      ],
    ],
  },
  // Has already fallen off, his legs just do not know it yet.
  surf: {
    loopSeconds: 1.3,
    keys: [
      [
        0,
        {
          hips: [0.08, -0.22, 0],
          tilt: [0.05, 0, 0.16],
          chest: [-0.05, 0.1, -0.2],
          leftArm: [
            [0.7, 0.75, 0.15],
            [0.35, 1, 0.2],
          ],
          rightArm: [
            [0.95, -0.3, 0.1],
            [0.8, -0.2, 0.5],
          ],
          leftFoot: [0.46, 0, 0.1, 0],
          rightFoot: [0.46, 0, -0.1, 0.1],
          crown: [-0.5, 0.25],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.65,
        {
          hips: [-0.08, -0.3, 0],
          tilt: [0.05, 0, -0.16],
          chest: [-0.05, -0.1, 0.2],
          leftArm: [
            [0.95, -0.3, 0.1],
            [0.8, -0.2, 0.5],
          ],
          rightArm: [
            [0.7, 0.75, 0.15],
            [0.35, 1, 0.2],
          ],
          leftFoot: [0.46, 0, 0.1, 0.1],
          rightFoot: [0.46, 0, -0.1, 0],
          crown: [-0.6, -0.25],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Falls over backwards on purpose and leaves the arms behind.
  duck: {
    keys: [
      [
        0,
        {
          hips: [0, -0.68, 0.45],
          tilt: [-1.08, 0, 0],
          chest: [-0.3, 0, 0],
          leftArm: [
            [0.85, 0.1, 0.5],
            [0.4, -0.3, 0.85],
          ],
          rightArm: [
            [0.9, 0.35, 0.1],
            [0.75, 0.2, 0.6],
          ],
          leftFoot: [0.44, 0, 0.2, 0],
          rightFoot: [0.44, 0, 0.05, 0],
          crown: [-0.9, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.14,
        {
          hips: [0, -0.72, 0.48],
          tilt: [-1.14, 0, 0],
          chest: [-0.32, 0, 0],
          leftArm: [
            [0.85, 0.1, 0.5],
            [0.4, -0.3, 0.85],
          ],
          rightArm: [
            [0.9, 0.35, 0.1],
            [0.75, 0.2, 0.6],
          ],
          leftFoot: [0.44, 0, 0.2, 0],
          rightFoot: [0.44, 0, 0.05, 0],
          crown: [-0.4, 0.1],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  handling: splitterHandling,
  haul: splitterHaul,
  reach: splitterReach,
  saw: splitterSaw,
  finale: splitterFinale,
  roll: splitterRoll,
};
