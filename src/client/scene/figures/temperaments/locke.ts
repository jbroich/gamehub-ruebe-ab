import { lockeBrawl } from "../brawls/locke.ts";
import { lockeRiding } from "../rides/locke.ts";
import { lockeRoll } from "../rolls/locke.ts";
import { lockeHandling } from "../handling/locke.ts";
import { lockeFinale } from "../finales/locke.ts";
import { lockeHaul } from "../hauls/locke.ts";
import { lockeTugging } from "../tugging/locke.ts";
import type { LimbPose } from "../pose.ts";
import { lockeReach } from "../reaches/locke.ts";
import { lockeSaw } from "../saws/locke.ts";
import { lockeSneak } from "../sneaks/locke.ts";
import type { Temperament } from "../temperament.ts";

/** The handbag stays off the ground and off her legs. */
const carrying: LimbPose = [
  [0.85, -0.5, 0],
  [0.25, -0.75, 0.25],
];
/** As far away from the perm as such a short arm gets. */
const swinging: LimbPose = [
  [0.95, 0.1, 0.15],
  [0.8, 0.15, 0.4],
];
const threatening: LimbPose = [
  [0.75, -0.45, 0.25],
  [-0.25, 0.75, 0.75],
];
const raised: LimbPose = [
  [0.9, 0.4, 0.25],
  [0.3, 0.9, 0.35],
];
/** One forearm on top of the other one, in front of the dress. */
const foldedAbove: LimbPose = [
  [-0.05, -0.42, 0.9],
  [-1, 0.12, 0.12],
];
const foldedBelow: LimbPose = [
  [0.05, -0.66, 0.75],
  [-1, 0.12, 0.3],
];

/**
 * Locke is never in a hurry, the others are just slow. Many short steps, a back
 * as stiff as a board, and a handbag that arrives a moment after her.
 */
export const lockeTemperament: Temperament = {
  walk: {
    speed: 1.5,
    stride: 0.95,
    contact: 0.6,
    reach: 0.25,
    heelStrike: 0.2,
    pushOff: 0.45,
    lift: 0.1,
    kick: 0,
    width: 0.2,
    toesOut: 0.32,
    kneeOut: 0.35,
    crouch: 0.035,
    bounce: -0.02,
    stomp: 0.4,
    sway: 0.045,
    roll: 0.07,
    hipTwist: 0.1,
    chestTwist: -0.03,
    lean: 0.03,
    chestLean: 0.05,
    nod: 0.012,
    squash: 0.006,
    armJerk: 0.35,
    armDelay: 0.03,
    fistTurn: -1.2,
    crownTrail: 0.02,
    crownWhip: 0.12,
    coatTrail: 0.1,
    pendulum: { trail: 0.08, withArm: 0.34, withStep: 0.06, sideways: 0.08 },
    leftArm: {
      front: [
        [0.8, -0.5, 0.28],
        [0.2, -0.75, 0.45],
      ],
      back: [
        [0.85, -0.5, -0.3],
        [0.3, -0.8, 0],
      ],
    },
    rightArm: {
      front: [
        [0.75, -0.6, 0.4],
        [-0.3, 0.3, 0.85],
      ],
      back: [
        [0.8, -0.65, -0.4],
        [0, -0.25, 0.9],
      ],
    },
  },
  run: {
    speed: 5,
    stride: 1.85,
    contact: 0.4,
    reach: 0.24,
    heelStrike: 0.12,
    pushOff: 0.7,
    lift: 0.13,
    kick: 0.07,
    width: 0.17,
    toesOut: 0.18,
    kneeOut: 0.25,
    crouch: 0.07,
    bounce: 0.03,
    stomp: 0.3,
    sway: 0.03,
    roll: 0.06,
    hipTwist: 0.16,
    chestTwist: -0.04,
    lean: 0.12,
    chestLean: 0.03,
    nod: 0.02,
    squash: 0.01,
    armJerk: 0.4,
    armDelay: 0.03,
    fistTurn: -1.2,
    crownTrail: 0.14,
    crownWhip: 0.16,
    coatTrail: 0.35,
    pendulum: { trail: 0.55, withArm: 0.45, withStep: 0.08, sideways: 0.12 },
    leftArm: {
      front: [
        [0.85, -0.3, 0.4],
        [0.35, -0.55, 0.65],
      ],
      back: [
        [0.9, -0.35, -0.3],
        [0.5, -0.75, 0.05],
      ],
    },
    rightArm: {
      front: [
        [0.7, -0.45, 0.65],
        [-0.3, 0.55, 0.75],
      ],
      back: [
        [0.8, -0.5, -0.55],
        [0.05, -0.1, 0.95],
      ],
    },
  },
  brawl: lockeBrawl,
  riding: lockeRiding,
  sneak: lockeSneak,
  tugging: lockeTugging,
  breath: { depth: 0.01, seconds: 3.9 },
  landing: { depth: 0.1, seconds: 0.07, squash: 0.025 },
  // Looks at somebody over her glasses, puts them back in place, and lets the
  // handbag swing because she has been waiting for long enough.
  habits: {
    loopSeconds: 12,
    keys: [
      [0, {}],
      [2.2, {}],
      [
        2.9,
        {
          hips: [0.02, -0.01, 0.02],
          tilt: [0.06, -0.08, 0],
          chest: [0.17, -0.2, 0],
          crown: [0.2, 0],
        },
      ],
      [
        4.1,
        {
          hips: [-0.02, -0.01, 0.02],
          tilt: [0.06, 0.08, 0],
          chest: [0.18, 0.22, 0],
          crown: [0.2, 0],
        },
      ],
      [
        4.8,
        {
          tilt: [0.03, 0, 0],
          chest: [0.1, 0.02, 0],
          rightArm: [
            [0.4, -0.25, 0.85],
            [-0.75, 0.6, 0.12],
          ],
          crown: [0.1, 0],
        },
      ],
      [
        5.1,
        {
          chest: [-0.02, 0, 0],
          rightArm: [
            [0.4, -0.15, 0.85],
            [-0.75, 0.68, 0.1],
          ],
          crown: [-0.1, 0],
        },
      ],
      [6, {}],
      [7.6, {}],
      [
        8.1,
        {
          hips: [0.03, 0, 0],
          tilt: [0, 0, 0.03],
          leftArm: carrying,
          pendulum: [0.45, 0],
        },
      ],
      [
        8.6,
        {
          hips: [0.03, 0, 0],
          tilt: [0, 0, 0.03],
          leftArm: carrying,
          rightFoot: [0.26, 0, 0.02, -0.3],
          pendulum: [-0.5, 0],
        },
      ],
      [
        9.1,
        {
          hips: [0.02, 0, 0],
          tilt: [0, 0, 0.02],
          leftArm: carrying,
          rightFoot: [0.26, 0, 0.02, 0],
          pendulum: [0.4, 0],
        },
      ],
      [
        9.6,
        {
          hips: [0.02, 0, 0],
          tilt: [0, 0, 0.02],
          leftArm: carrying,
          rightFoot: [0.26, 0, 0.02, -0.3],
          pendulum: [-0.3, 0],
        },
      ],
      [10.1, { leftArm: carrying, pendulum: [0.15, 0] }],
      [10.8, {}],
    ],
  },
  // Holds down her dress, as if this was only a puddle.
  jump: {
    keys: [
      [-0.12, {}],
      [
        -0.04,
        {
          hips: [0, -0.13, -0.02],
          tilt: [0.12, 0, 0],
          chest: [0.12, 0, 0],
          leftArm: [
            [0.8, -0.35, -0.4],
            [0.35, -0.75, -0.1],
          ],
          rightArm: threatening,
          pendulum: [-0.5, 0],
          swell: 0.02,
          expression: "STRAINED",
        },
      ],
      [
        0.05,
        {
          tilt: [0.05, 0, 0],
          chest: [-0.05, 0, 0],
          leftArm: [
            [0.9, -0.1, 0.4],
            [0.6, 0.1, 0.6],
          ],
          rightArm: [
            [0.5, -0.65, 0.5],
            [-0.55, -0.2, 0.75],
          ],
          leftFoot: [0.24, 0.02, -0.12, 0.8],
          rightFoot: [0.24, 0.06, 0, 0.5],
          crown: [0.3, 0],
          pendulum: [-0.4, -0.1],
          looseFeet: 0.3,
          expression: "STRAINED",
        },
      ],
      [
        0.27,
        {
          tilt: [0.04, 0, 0],
          chest: [0.08, -0.1, 0],
          leftArm: [
            [0.9, 0.25, 0.2],
            [0.75, 0.45, 0.3],
          ],
          rightArm: [
            [0.35, -0.8, 0.5],
            [-0.5, -0.55, 0.65],
          ],
          leftFoot: [0.24, 0.13, 0.14, 0.1],
          rightFoot: [0.24, 0.17, -0.02, 0.45],
          crown: [-0.1, 0],
          coatTrail: 0.3,
          pendulum: [0.5, -1],
          looseFeet: 0.6,
          expression: "STRAINED",
        },
      ],
      [
        0.567,
        {
          hips: [0, -0.01, 0],
          tilt: [0.03, 0, 0],
          leftArm: [
            [0.9, 0.3, 0.1],
            [0.75, 0.4, 0.25],
          ],
          rightArm: [
            [0.4, -0.75, 0.5],
            [-0.5, -0.5, 0.7],
          ],
          leftFoot: [0.26, 0, 0.05, 0.2],
          rightFoot: [0.26, 0, -0.03, 0.25],
          crown: [-0.35, 0],
          coatTrail: 0.9,
          pendulum: [0.1, -1.5],
        },
      ],
    ],
  },
  stagger: {
    keys: [
      [
        0,
        {
          chest: [0.2, 0, 0],
          leftArm: [
            [0.6, -0.4, 0.8],
            [0.3, -0.1, 0.95],
          ],
          rightArm: [
            [0.55, -0.35, 0.8],
            [0.1, 0.2, 1],
          ],
          leftFoot: [0.24, 0, 0.12, -0.3],
          rightFoot: [0.24, 0.02, 0.05, -0.15],
          crown: [0.4, 0],
          pendulum: [0.6, 0],
          expression: "HIT",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.03, 0],
          chest: [-0.1, 0.14, 0.06],
          leftArm: [
            [0.9, 0.25, 0.35],
            [0.7, 0.4, 0.5],
          ],
          rightArm: [
            [0.9, 0.1, 0.4],
            [0.4, 0.75, 0.5],
          ],
          leftFoot: [0.28, 0.1, -0.1, 0.3],
          rightFoot: [0.24, 0, 0.12, -0.3],
          crown: [-0.3, 0.2],
          coatTrail: 0.4,
          pendulum: [1.5, -0.5],
          expression: "HIT",
        },
      ],
      [
        0.26,
        {
          hips: [0.02, -0.06, 0],
          chest: [0.05, -0.14, -0.07],
          leftArm: [
            [0.95, -0.1, 0.1],
            [0.75, -0.1, 0.4],
          ],
          rightArm: [
            [0.9, 0.3, 0.3],
            [0.45, 0.8, 0.4],
          ],
          leftFoot: [0.32, 0, -0.2, 0.25],
          rightFoot: [0.26, 0.08, -0.04, 0.3],
          crown: [0.3, -0.2],
          pendulum: [0.3, -1],
          expression: "HIT",
        },
      ],
      [
        0.42,
        {
          hips: [0, -0.05, 0],
          chest: [0.12, 0, 0],
          leftArm: carrying,
          rightArm: threatening,
          leftFoot: [0.3, 0, -0.08, 0.15],
          rightFoot: [0.28, 0, 0.06, 0],
          pendulum: [-0.5, -0.1],
          expression: "HIT",
        },
      ],
    ],
  },
  // The handbag comes from far behind, and there is a brick in it.
  shove: {
    keys: [
      [
        0,
        {
          hips: [0, -0.04, -0.04],
          tilt: [-0.02, -0.15, 0],
          chest: [0, -0.35, 0],
          leftArm: [
            [0.85, -0.2, -0.45],
            [0.5, -0.35, -0.3],
          ],
          rightArm: threatening,
          pendulum: [-1.3, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.08,
        {
          hips: [0, -0.08, 0.12],
          tilt: [0.12, 0.2, 0],
          chest: [0.08, 0.5, 0],
          leftArm: [
            [0.65, -0.05, 0.8],
            [0.6, 0, 0.85],
          ],
          rightArm: [
            [0.8, -0.6, -0.3],
            [-0.1, 0.2, 0.95],
          ],
          leftFoot: [0.2, 0, 0.24, 0],
          rightFoot: [0.24, 0, -0.18, 0.5],
          crown: [0.4, 0],
          pendulum: [1.35, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.2,
        {
          hips: [0, -0.08, 0.13],
          tilt: [0.12, 0.24, 0],
          chest: [0.08, 0.56, 0.04],
          leftArm: [
            [0.5, 0, 0.9],
            [0.35, 0.05, 0.95],
          ],
          rightArm: [
            [0.8, -0.6, -0.35],
            [-0.1, 0.1, 0.95],
          ],
          leftFoot: [0.2, 0, 0.24, 0],
          rightFoot: [0.24, 0, -0.18, 0.55],
          crown: [-0.2, 0],
          pendulum: [1.7, 0.25],
          expression: "STRAINED",
        },
      ],
      [
        0.45,
        {
          hips: [0, -0.02, 0.03],
          tilt: [0.03, 0.05, 0],
          chest: [0.04, 0.1, 0],
          leftArm: [
            [0.8, -0.45, 0.35],
            [0.3, -0.6, 0.5],
          ],
          rightArm: threatening,
          leftFoot: [0.24, 0, 0.1, 0],
          rightFoot: [0.26, 0, -0.02, 0.1],
          pendulum: [0.1, 0],
        },
      ],
    ],
  },
  // Sits in the air like on a chair and shakes her fist at whoever is to blame.
  fall: {
    loopSeconds: 0.6,
    keys: [
      [
        0,
        {
          tilt: [-0.4, 0.05, 0.14],
          chest: [0.12, 0.12, 0],
          leftArm: [
            [0.85, 0.6, 0.1],
            [0.65, 0.8, 0.1],
          ],
          rightArm: [
            [0.95, 0.15, 0.3],
            [0.35, 0.9, 0.35],
          ],
          leftFoot: [0.28, 0.2, 0.36, -0.35],
          rightFoot: [0.28, 0.06, 0.12, 0.3],
          crown: [-0.5, 0.2],
          coatTrail: 1,
          pendulum: [0, -2.4],
          looseFeet: 1,
          expression: "HIT",
        },
      ],
      [
        0.3,
        {
          tilt: [-0.5, -0.05, -0.1],
          chest: [0.12, -0.12, 0],
          leftArm: [
            [0.9, 0.45, 0.1],
            [0.75, 0.7, 0.1],
          ],
          rightArm: [
            [0.95, 0.05, 0.35],
            [0.25, 0.55, 0.8],
          ],
          leftFoot: [0.28, 0.06, 0.12, 0.3],
          rightFoot: [0.28, 0.2, 0.36, -0.35],
          crown: [-0.5, -0.2],
          coatTrail: 1.15,
          pendulum: [0.2, -2.75],
          looseFeet: 1,
          expression: "HIT",
        },
      ],
    ],
  },
  // Lets the handbag go all the way around, once forward and once back. The
  // face says that nothing else was to be expected.
  cheer: {
    loopSeconds: 3.4,
    keys: [
      [
        0,
        {
          chest: [-0.03, 0.05, 0],
          leftArm: swinging,
          rightArm: threatening,
          pendulum: [0, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.22,
        {
          hips: [0.03, -0.05, 0],
          tilt: [0.03, 0, 0.05],
          chest: [0.05, -0.15, 0],
          leftArm: swinging,
          rightArm: threatening,
          crown: [0.15, 0],
          pendulum: [-0.7, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.95,
        {
          hips: [-0.03, 0, 0],
          tilt: [-0.05, 0, -0.05],
          chest: [-0.08, 0.15, 0],
          leftArm: swinging,
          rightArm: raised,
          leftFoot: [0.28, 0, 0.05, 0],
          rightFoot: [0.26, 0.07, 0.08, -0.1],
          crown: [-0.15, 0],
          pendulum: [6.9, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.15,
        {
          hips: [0, -0.06, 0],
          tilt: [0.05, 0, 0],
          chest: [0.06, 0.1, 0],
          leftArm: swinging,
          rightArm: threatening,
          rightFoot: [0.28, 0, 0.06, 0],
          swell: 0.02,
          crown: [0.3, 0],
          pendulum: [6.6, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.65,
        {
          chest: [-0.04, 0, 0],
          leftArm: swinging,
          rightArm: threatening,
          pendulum: [6.283, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.9,
        {
          hips: [-0.03, -0.05, 0],
          tilt: [0.02, 0, -0.04],
          chest: [0.02, 0.15, 0],
          leftArm: swinging,
          rightArm: threatening,
          crown: [0.15, 0],
          pendulum: [6.95, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.65,
        {
          hips: [0.03, 0, 0],
          tilt: [-0.05, 0, 0.05],
          chest: [-0.08, -0.12, 0],
          leftArm: swinging,
          rightArm: raised,
          leftFoot: [0.26, 0.07, 0.08, -0.1],
          rightFoot: [0.28, 0, 0.02, 0],
          crown: [-0.15, 0],
          pendulum: [-0.6, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.85,
        {
          hips: [0, -0.06, 0],
          tilt: [0.05, 0, 0],
          chest: [0.06, 0, 0],
          leftArm: swinging,
          rightArm: threatening,
          leftFoot: [0.28, 0, 0.06, 0],
          swell: 0.02,
          crown: [0.3, 0],
          pendulum: [-0.35, 0],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Folds her arms, turns away and taps her foot until somebody apologizes.
  sulk: {
    loopSeconds: 5,
    keys: [
      [
        0,
        {
          hips: [0.02, -0.02, 0],
          tilt: [-0.02, 0.45, 0],
          chest: [-0.02, 0.3, 0],
          leftArm: foldedAbove,
          rightArm: foldedBelow,
          leftFoot: [0.2, 0, 0.12, 0],
          rightFoot: [0.24, 0, -0.06, 0],
          pendulum: [0.12, 0.05],
          expression: "SULKING",
        },
      ],
      [
        0.9,
        {
          hips: [0.02, -0.02, 0],
          tilt: [-0.02, 0.45, 0],
          chest: [-0.02, 0.3, 0],
          leftArm: foldedAbove,
          rightArm: foldedBelow,
          leftFoot: [0.2, 0, 0.12, -0.35],
          rightFoot: [0.24, 0, -0.06, 0],
          pendulum: [0.12, 0.05],
          expression: "SULKING",
        },
      ],
      [
        1.2,
        {
          hips: [0.02, -0.02, 0],
          tilt: [-0.02, 0.45, 0],
          chest: [-0.01, 0.3, 0],
          leftArm: foldedAbove,
          rightArm: foldedBelow,
          leftFoot: [0.2, 0, 0.12, 0],
          rightFoot: [0.24, 0, -0.06, 0],
          pendulum: [0.12, 0.08],
          expression: "SULKING",
        },
      ],
      [
        1.5,
        {
          hips: [0.02, -0.02, 0],
          tilt: [-0.02, 0.45, 0],
          chest: [-0.02, 0.28, 0],
          leftArm: foldedAbove,
          rightArm: foldedBelow,
          leftFoot: [0.2, 0, 0.12, -0.35],
          rightFoot: [0.24, 0, -0.06, 0],
          pendulum: [0.12, 0.05],
          expression: "SULKING",
        },
      ],
      [
        1.8,
        {
          hips: [0.02, -0.02, 0],
          tilt: [-0.01, 0.42, 0],
          chest: [0, 0.2, 0],
          leftArm: foldedAbove,
          rightArm: foldedBelow,
          leftFoot: [0.2, 0, 0.12, 0],
          rightFoot: [0.24, 0, -0.06, 0],
          pendulum: [0.12, 0],
          expression: "SULKING",
        },
      ],
      // Is anybody looking?
      [
        2.7,
        {
          hips: [0.01, -0.02, 0],
          tilt: [0.02, 0.32, 0],
          chest: [0.07, -0.3, 0.03],
          leftArm: foldedAbove,
          rightArm: foldedBelow,
          leftFoot: [0.2, 0, 0.12, 0],
          rightFoot: [0.24, 0, -0.06, 0],
          crown: [0.15, 0],
          pendulum: [0.12, -0.05],
          expression: "SULKING",
        },
      ],
      [
        3.5,
        {
          hips: [0.01, -0.02, 0],
          tilt: [0.02, 0.32, 0],
          chest: [0.07, -0.3, 0.03],
          leftArm: foldedAbove,
          rightArm: foldedBelow,
          leftFoot: [0.2, 0, 0.12, 0],
          rightFoot: [0.24, 0, -0.06, 0],
          crown: [0.15, 0],
          pendulum: [0.12, 0],
          expression: "SULKING",
        },
      ],
      [
        3.85,
        {
          hips: [0.02, 0, 0],
          tilt: [-0.05, 0.5, 0],
          chest: [-0.1, 0.36, 0],
          leftArm: foldedAbove,
          rightArm: foldedBelow,
          leftFoot: [0.2, 0, 0.12, 0],
          rightFoot: [0.24, 0, -0.06, 0],
          crown: [-0.25, 0],
          pendulum: [0.2, 0.25],
          expression: "SULKING",
        },
      ],
    ],
  },
  // Holds her balance with the handbag, and everybody else with a look.
  surf: {
    loopSeconds: 2.4,
    keys: [
      [
        0,
        {
          hips: [0.03, -0.05, 0],
          tilt: [0.03, 0, 0.06],
          chest: [0.02, 0.06, 0],
          leftArm: swinging,
          rightArm: threatening,
          leftFoot: [0.32, 0, 0.05, 0],
          rightFoot: [0.32, 0, -0.05, 0],
          crown: [-0.2, 0.05],
          pendulum: [-0.25, 0.2],
          coatTrail: 0.3,
          expression: "STRAINED",
        },
      ],
      [
        1.2,
        {
          hips: [-0.03, -0.07, 0],
          tilt: [0.03, 0, -0.06],
          chest: [0.02, -0.06, 0],
          leftArm: swinging,
          rightArm: threatening,
          leftFoot: [0.32, 0, 0.05, 0],
          rightFoot: [0.32, 0, -0.05, 0],
          crown: [-0.25, -0.05],
          pendulum: [0.15, -0.2],
          coatTrail: 0.4,
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Nobody touches the perm, so it goes down first.
  duck: {
    keys: [
      [
        0,
        {
          hips: [0, -0.12, -0.12],
          tilt: [1.1, 0, 0],
          chest: [0.2, 0, 0],
          leftArm: [
            [0.85, 0.3, -0.25],
            [0.7, 0.3, -0.5],
          ],
          rightArm: [
            [0.65, 0.6, 0.35],
            [-0.35, 0.85, 0.2],
          ],
          leftFoot: [0.34, 0, 0.06, 0],
          rightFoot: [0.34, 0, -0.04, 0],
          crown: [0.25, 0],
          pendulum: [-0.4, 0.3],
          expression: "STRAINED",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.14, -0.14],
          tilt: [1.18, 0, 0],
          chest: [0.22, 0, 0],
          leftArm: [
            [0.85, 0.3, -0.25],
            [0.7, 0.3, -0.5],
          ],
          rightArm: [
            [0.65, 0.6, 0.35],
            [-0.35, 0.85, 0.2],
          ],
          leftFoot: [0.34, 0, 0.06, 0],
          rightFoot: [0.34, 0, -0.04, 0],
          crown: [0.1, 0],
          pendulum: [0, 0.2],
          expression: "STRAINED",
        },
      ],
    ],
  },
  handling: lockeHandling,
  haul: lockeHaul,
  reach: lockeReach,
  saw: lockeSaw,
  finale: lockeFinale,
  roll: lockeRoll,
};
