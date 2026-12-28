import { knarzBrawl } from "../brawls/knarz.ts";
import { knarzRiding } from "../rides/knarz.ts";
import { knarzRoll } from "../rolls/knarz.ts";
import { knarzHandling } from "../handling/knarz.ts";
import { knarzFinale } from "../finales/knarz.ts";
import { knarzHaul } from "../hauls/knarz.ts";
import { knarzTugging } from "../tugging/knarz.ts";
import type { LimbPose } from "../pose.ts";
import { knarzReach } from "../reaches/knarz.ts";
import { knarzSaw } from "../saws/knarz.ts";
import { knarzSneak } from "../sneaks/knarz.ts";
import type { Temperament } from "../temperament.ts";

const heldHigh: LimbPose = [
  [0.75, 0.6, 0.15],
  [0.1, 1, 0.25],
];
const heldLow: LimbPose = [
  [0.75, -0.6, 0.35],
  [-0.1, -0.35, 1],
];
const hanging: LimbPose = [
  [0.5, -0.85, 0.35],
  [-0.1, -1, 0.25],
];

/**
 * Knarz weighs more than the other three together. Every step is a decision and
 * shakes the ground, and the whole body rolls over the leg it stands on.
 */
export const knarzTemperament: Temperament = {
  walk: {
    speed: 1.8,
    stride: 1.25,
    contact: 0.62,
    reach: 0.3,
    heelStrike: 0.22,
    pushOff: 0.5,
    lift: 0.17,
    kick: 0,
    width: 0.4,
    toesOut: 0.3,
    kneeOut: 0.6,
    crouch: 0.04,
    bounce: -0.03,
    stomp: 0.5,
    sway: 0.12,
    roll: 0.15,
    hipTwist: 0.14,
    chestTwist: 0.1,
    lean: 0.05,
    chestLean: 0.04,
    nod: 0.03,
    squash: 0.012,
    armJerk: 0.2,
    armDelay: 0.07,
    fistTurn: -1.2,
    crownTrail: 0.08,
    crownWhip: 0.14,
    coatTrail: 0,
    leftArm: {
      front: [
        [0.65, -0.75, 0.4],
        [-0.1, -0.8, 0.7],
      ],
      back: [
        [0.65, -0.75, -0.35],
        [0.05, -1, 0.15],
      ],
    },
    rightArm: {
      front: [
        [0.65, -0.75, 0.4],
        [-0.1, -0.8, 0.7],
      ],
      back: [
        [0.65, -0.75, -0.35],
        [0.05, -1, 0.15],
      ],
    },
  },
  run: {
    speed: 5,
    stride: 2.4,
    contact: 0.31,
    reach: 0.28,
    heelStrike: 0.28,
    pushOff: 0.85,
    lift: 0.17,
    kick: 0.08,
    width: 0.34,
    toesOut: 0.15,
    kneeOut: 0.35,
    crouch: 0.055,
    bounce: 0.07,
    stomp: 0.6,
    sway: 0.1,
    roll: 0.13,
    hipTwist: 0.2,
    chestTwist: 0.16,
    lean: 0.16,
    chestLean: 0.08,
    nod: 0.06,
    squash: 0.022,
    armJerk: 0.25,
    armDelay: 0.04,
    fistTurn: -1.2,
    crownTrail: 0.35,
    crownWhip: 0.3,
    coatTrail: 0,
    leftArm: {
      front: [
        [0.6, -0.5, 0.75],
        [-0.25, 0.35, 0.9],
      ],
      back: [
        [0.7, -0.6, -0.6],
        [0.15, -0.8, 0.35],
      ],
    },
    rightArm: {
      front: [
        [0.6, -0.5, 0.75],
        [-0.25, 0.35, 0.9],
      ],
      back: [
        [0.7, -0.6, -0.6],
        [0.15, -0.8, 0.35],
      ],
    },
  },
  brawl: knarzBrawl,
  riding: knarzRiding,
  sneak: knarzSneak,
  tugging: knarzTugging,
  breath: { depth: 0.012, seconds: 3.4 },
  landing: { depth: 0.15, seconds: 0.07, squash: 0.035 },
  // Shifts his weight, then grinds one fist into the other hand.
  habits: {
    loopSeconds: 11,
    keys: [
      [0, {}],
      [2.6, {}],
      [3.4, { hips: [0.07, -0.01, 0], tilt: [0, 0.05, 0.05] }],
      [5, { hips: [0.07, -0.01, 0], tilt: [0, 0.05, 0.05] }],
      [
        5.7,
        {
          hips: [-0.03, -0.02, 0],
          chest: [0.1, -0.12, 0],
          leftArm: [
            [0.05, -0.95, 0.6],
            [-0.75, 0.05, 0.7],
          ],
          rightArm: [
            [0, -0.85, 0.65],
            [-0.75, 0, 0.75],
          ],
          wrists: [0, -1.4],
        },
      ],
      [
        6.2,
        {
          hips: [-0.03, -0.03, 0],
          chest: [0.12, 0.12, 0.03],
          leftArm: [
            [-0.05, -0.95, 0.6],
            [-0.75, 0.1, 0.7],
          ],
          rightArm: [
            [0, -0.75, 0.7],
            [-0.75, -0.05, 0.75],
          ],
          expression: "STRAINED",
          wrists: [0, -1.6],
        },
      ],
      [
        6.7,
        {
          hips: [-0.03, -0.02, 0],
          chest: [0.1, -0.12, -0.03],
          leftArm: [
            [0.05, -0.8, 0.65],
            [-0.75, 0, 0.7],
          ],
          rightArm: [
            [-0.05, -0.95, 0.6],
            [-0.75, 0.05, 0.75],
          ],
          wrists: [0, -1.4],
        },
      ],
      [7.6, {}],
      [8.6, { hips: [-0.05, 0, 0], tilt: [0, -0.04, -0.04] }],
      [9.8, {}],
    ],
  },
  jump: {
    keys: [
      [-0.12, {}],
      [
        -0.04,
        {
          hips: [0, -0.2, -0.04],
          tilt: [0.15, 0, 0],
          chest: [0.12, 0, 0],
          swell: 0.03,
          leftArm: [
            [0.65, -0.65, -0.55],
            [0.1, -0.85, -0.1],
          ],
          rightArm: [
            [0.65, -0.65, -0.55],
            [0.1, -0.85, -0.1],
          ],
          expression: "STRAINED",
        },
      ],
      [
        0.05,
        {
          tilt: [0.12, 0, 0],
          chest: [-0.05, 0, 0],
          swell: -0.03,
          leftArm: [
            [0.7, 0.3, 0.6],
            [0.05, 0.9, 0.5],
          ],
          rightArm: [
            [0.8, 0.1, 0.55],
            [0.1, 0.9, 0.5],
          ],
          leftFoot: [0.36, 0.02, -0.16, 0.85],
          rightFoot: [0.36, 0.02, -0.02, 0.6],
          crown: [0.35, 0],
          looseFeet: 0.3,
          expression: "STRAINED",
        },
      ],
      [
        0.26,
        {
          tilt: [0.05, 0, 0],
          chest: [0.12, 0.08, 0],
          leftArm: heldHigh,
          rightArm: [
            [0.9, 0.25, -0.1],
            [0.4, 0.9, 0.2],
          ],
          leftFoot: [0.42, 0.24, 0.24, -0.1],
          rightFoot: [0.42, 0.16, -0.18, 0.7],
          crown: [-0.1, 0],
          looseFeet: 0.6,
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.567,
        {
          hips: [0, -0.02, 0],
          tilt: [0.06, 0, 0],
          leftArm: [
            [0.9, 0.35, 0.1],
            [0.35, 0.7, 0.35],
          ],
          rightArm: [
            [0.95, 0.2, 0.1],
            [0.4, 0.7, 0.35],
          ],
          leftFoot: [0.44, 0, 0.1, -0.1],
          rightFoot: [0.44, 0, -0.04, 0.05],
          crown: [-0.45, 0],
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
          chest: [0.18, 0, 0],
          leftArm: [
            [0.5, -0.1, 0.9],
            [0, 0.05, 1],
          ],
          rightArm: [
            [0.5, -0.1, 0.9],
            [0, 0.05, 1],
          ],
          swell: 0.04,
          leftFoot: [0.44, 0, 0.12, -0.35],
          rightFoot: [0.44, 0.02, 0.05, -0.2],
          crown: [0.5, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.12,
        {
          hips: [0.02, -0.03, 0],
          chest: [-0.1, 0.12, 0.06],
          leftArm: [
            [0.8, 0.3, 0.5],
            [0.35, 0.7, 0.6],
          ],
          rightArm: [
            [0.85, 0, 0.5],
            [0.3, 0.6, 0.7],
          ],
          leftFoot: [0.46, 0.14, -0.12, 0.3],
          rightFoot: [0.44, 0, 0.12, -0.35],
          crown: [-0.4, 0.2],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.26,
        {
          hips: [-0.04, -0.06, 0],
          chest: [0.05, -0.12, -0.08],
          leftArm: [
            [0.95, 0.05, 0.2],
            [0.5, 0.6, 0.5],
          ],
          rightArm: [
            [0.8, 0.4, 0.35],
            [0.35, 0.8, 0.4],
          ],
          leftFoot: [0.5, 0, -0.2, 0.15],
          rightFoot: [0.46, 0.12, -0.05, 0.3],
          crown: [0.3, -0.2],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.42,
        {
          hips: [0, -0.08, 0],
          chest: [0.12, 0, 0],
          leftArm: [
            [0.8, -0.5, 0.3],
            [0.2, -0.4, 0.8],
          ],
          rightArm: [
            [0.8, -0.5, 0.3],
            [0.2, -0.4, 0.8],
          ],
          leftFoot: [0.5, 0, -0.05, 0.1],
          rightFoot: [0.48, 0, 0.05, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
  // Rams both hands forward with his whole weight.
  shove: {
    keys: [
      [
        0,
        {
          hips: [0, -0.06, -0.05],
          chest: [-0.12, 0, 0],
          leftArm: [
            [0.65, -0.6, -0.1],
            [-0.05, 0.1, 1],
          ],
          rightArm: [
            [0.65, -0.6, -0.1],
            [-0.05, 0.1, 1],
          ],
          hasOpenHands: true,
          wrists: [-0.8, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.08,
        {
          hips: [0, -0.1, 0.16],
          tilt: [0.2, 0, 0],
          chest: [0.16, 0, 0],
          leftArm: [
            [0.2, -0.25, 1],
            [-0.12, 0.12, 1],
          ],
          rightArm: [
            [0.2, -0.25, 1],
            [-0.12, 0.12, 1],
          ],
          leftFoot: [0.42, 0, 0.3, 0],
          rightFoot: [0.44, 0, -0.18, 0.5],
          crown: [0.55, 0],
          swell: -0.02,
          hasOpenHands: true,
          wrists: [-1.1, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.2,
        {
          hips: [0, -0.1, 0.19],
          tilt: [0.22, 0, 0],
          chest: [0.18, 0, 0],
          leftArm: [
            [0.22, -0.25, 1],
            [-0.1, 0.05, 1],
          ],
          rightArm: [
            [0.22, -0.25, 1],
            [-0.1, 0.05, 1],
          ],
          leftFoot: [0.42, 0, 0.3, 0],
          rightFoot: [0.44, 0, -0.18, 0.55],
          crown: [-0.2, 0],
          hasOpenHands: true,
          wrists: [-1.1, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.45,
        {
          hips: [0, -0.03, 0.05],
          tilt: [0.05, 0, 0],
          chest: [0.05, 0, 0],
          leftArm: heldLow,
          rightArm: heldLow,
          leftFoot: [0.42, 0, 0.12, 0],
          rightFoot: [0.44, 0, 0, 0.1],
        },
      ],
    ],
  },
  // He drops like a stone and cannot believe it.
  fall: {
    loopSeconds: 0.7,
    keys: [
      [
        0,
        {
          tilt: [-0.25, 0, 0.1],
          chest: [0.1, 0.12, 0],
          leftArm: heldHigh,
          rightArm: [
            [0.9, 0.15, 0.35],
            [0.4, 0.9, 0.3],
          ],
          leftFoot: [0.46, 0.18, 0.28, -0.3],
          rightFoot: [0.44, 0.04, -0.2, 0.6],
          crown: [-0.35, 0.2],
          looseFeet: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.35,
        {
          tilt: [-0.35, 0, -0.1],
          chest: [0.1, -0.12, 0],
          leftArm: [
            [0.9, 0.15, 0.35],
            [0.4, 0.9, 0.3],
          ],
          rightArm: heldHigh,
          leftFoot: [0.44, 0.04, -0.2, 0.6],
          rightFoot: [0.46, 0.18, 0.28, -0.3],
          crown: [-0.35, -0.2],
          looseFeet: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
  // Tears both fists up and stamps, first with one foot, then with the other.
  cheer: {
    loopSeconds: 1.5,
    keys: [
      [
        0,
        {
          hips: [0.06, 0, 0],
          tilt: [-0.08, 0.06, 0.1],
          chest: [-0.12, 0.08, 0],
          leftArm: [
            [0.75, 0.75, 0.25],
            [0.05, 1, 0.1],
          ],
          rightArm: [
            [0.8, 0.45, 0.3],
            [-0.05, 1, 0.3],
          ],
          leftFoot: [0.5, 0.2, 0.14, -0.15],
          rightFoot: [0.4, 0, 0, 0],
          crown: [-0.25, -0.1],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.2,
        {
          hips: [0, -0.13, 0],
          tilt: [0.1, 0, 0],
          chest: [0.12, 0, 0],
          leftArm: [
            [0.85, -0.25, 0.5],
            [-0.05, 0.9, 0.45],
          ],
          rightArm: [
            [0.85, -0.25, 0.5],
            [-0.05, 0.9, 0.45],
          ],
          leftFoot: [0.5, 0, 0.06, 0],
          rightFoot: [0.42, 0, 0, 0],
          swell: 0.03,
          crown: [0.5, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.75,
        {
          hips: [-0.06, 0, 0],
          tilt: [-0.08, -0.06, -0.1],
          chest: [-0.12, -0.08, 0],
          leftArm: [
            [0.8, 0.45, 0.3],
            [-0.05, 1, 0.3],
          ],
          rightArm: [
            [0.75, 0.75, 0.25],
            [0.05, 1, 0.1],
          ],
          leftFoot: [0.4, 0, 0, 0],
          rightFoot: [0.5, 0.2, 0.14, -0.15],
          crown: [-0.25, 0.1],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.95,
        {
          hips: [0, -0.13, 0],
          tilt: [0.1, 0, 0],
          chest: [0.12, 0, 0],
          leftArm: [
            [0.85, -0.25, 0.5],
            [-0.05, 0.9, 0.45],
          ],
          rightArm: [
            [0.85, -0.25, 0.5],
            [-0.05, 0.9, 0.45],
          ],
          leftFoot: [0.42, 0, 0, 0],
          rightFoot: [0.5, 0, 0.06, 0],
          swell: 0.03,
          crown: [0.5, 0],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Hangs his arms, turns away and scrapes the ground with one boot.
  sulk: {
    loopSeconds: 4,
    keys: [
      [
        0,
        {
          hips: [0.05, -0.06, 0],
          tilt: [0.16, 0.12, 0.04],
          chest: [0.16, 0.08, 0.03],
          leftArm: hanging,
          rightArm: hanging,
          crown: [0.5, 0.1],
          expression: "SULKING",
        },
      ],
      [
        1.1,
        {
          hips: [0.08, -0.06, 0],
          tilt: [0.14, 0.16, 0.06],
          chest: [0.18, 0.14, 0.03],
          leftArm: hanging,
          rightArm: hanging,
          leftFoot: [0.42, 0.03, -0.16, 0.35],
          crown: [0.5, 0.1],
          expression: "SULKING",
        },
      ],
      [
        1.5,
        {
          hips: [0.08, -0.05, 0],
          tilt: [0.1, 0.12, 0.06],
          chest: [0.16, 0.1, 0.03],
          leftArm: [
            [0.55, -0.85, 0.2],
            [-0.05, -1, 0.2],
          ],
          rightArm: hanging,
          leftFoot: [0.42, 0.07, 0.3, -0.25],
          crown: [0.4, 0.1],
          expression: "SULKING",
        },
      ],
      [
        2.6,
        {
          hips: [0.02, -0.07, 0],
          tilt: [0.18, -0.02, 0.02],
          chest: [0.2, -0.06, 0],
          leftArm: hanging,
          rightArm: hanging,
          crown: [0.55, 0],
          expression: "SULKING",
        },
      ],
    ],
  },
  // Plants both boots and lets the canal come to him.
  surf: {
    loopSeconds: 2.2,
    keys: [
      [
        0,
        {
          hips: [0.04, -0.08, 0],
          tilt: [0.04, 0, 0.06],
          chest: [0.04, 0.06, 0.04],
          leftArm: [
            [0.95, -0.25, 0.2],
            [0.55, -0.5, 0.6],
          ],
          rightArm: [
            [0.95, 0.05, 0.2],
            [0.6, 0.1, 0.7],
          ],
          leftFoot: [0.56, 0, 0.06, 0],
          rightFoot: [0.56, 0, -0.04, 0],
          crown: [-0.35, 0.1],
          expression: "STRAINED",
        },
      ],
      [
        1.1,
        {
          hips: [-0.04, -0.1, 0],
          tilt: [0.04, 0, -0.06],
          chest: [0.04, -0.06, -0.04],
          leftArm: [
            [0.95, 0.05, 0.2],
            [0.6, 0.1, 0.7],
          ],
          rightArm: [
            [0.95, -0.25, 0.2],
            [0.55, -0.5, 0.6],
          ],
          leftFoot: [0.56, 0, 0.06, 0],
          rightFoot: [0.56, 0, -0.04, 0],
          crown: [-0.45, -0.1],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Drops forward like a boulder and hides the topknot below his fists.
  duck: {
    keys: [
      [
        0,
        {
          hips: [0, -0.16, -0.1],
          tilt: [0.95, 0, 0],
          chest: [0.12, 0, 0],
          swell: 0.05,
          leftArm: [
            [0.65, 0.55, 0.35],
            [-0.45, 0.85, 0.1],
          ],
          rightArm: [
            [0.65, 0.55, 0.35],
            [-0.45, 0.85, 0.1],
          ],
          leftFoot: [0.58, 0, 0.05, 0],
          rightFoot: [0.58, 0, -0.05, 0],
          crown: [0.7, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.18, -0.12],
          tilt: [1.02, 0, 0],
          chest: [0.12, 0, 0],
          swell: 0.03,
          leftArm: [
            [0.65, 0.55, 0.35],
            [-0.45, 0.85, 0.1],
          ],
          rightArm: [
            [0.65, 0.55, 0.35],
            [-0.45, 0.85, 0.1],
          ],
          leftFoot: [0.58, 0, 0.05, 0],
          rightFoot: [0.58, 0, -0.05, 0],
          crown: [0.4, 0],
          expression: "STRAINED",
        },
      ],
    ],
  },
  handling: knarzHandling,
  haul: knarzHaul,
  reach: knarzReach,
  saw: knarzSaw,
  finale: knarzFinale,
  roll: knarzRoll,
};
