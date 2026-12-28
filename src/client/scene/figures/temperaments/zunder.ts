import { zunderBrawl } from "../brawls/zunder.ts";
import { zunderRiding } from "../rides/zunder.ts";
import { zunderRoll } from "../rolls/zunder.ts";
import { zunderHandling } from "../handling/zunder.ts";
import { zunderFinale } from "../finales/zunder.ts";
import { zunderHaul } from "../hauls/zunder.ts";
import { zunderTugging } from "../tugging/zunder.ts";
import type { LimbPose } from "../pose.ts";
import { zunderReach } from "../reaches/zunder.ts";
import { zunderSaw } from "../saws/zunder.ts";
import { zunderSneak } from "../sneaks/zunder.ts";
import type { Temperament } from "../temperament.ts";

const leftGuard: LimbPose = [
  [0.8, -0.75, 0.3],
  [-0.3, 0.5, 0.85],
];
const rightGuard: LimbPose = [
  [0.85, -0.6, 0.1],
  [-0.1, 0.8, 0.7],
];
/** Straight ahead, although the shoulder is turned in behind the fist. */
const punch: LimbPose = [
  [0.6, 0.02, 0.8],
  [0.5, 0.08, 0.85],
];
const drawnBack: LimbPose = [
  [0.75, -0.6, -0.5],
  [-0.1, 0.35, 1],
];
const hanging: LimbPose = [
  [0.4, -0.95, 0.15],
  [0, -1, 0.25],
];

/**
 * Zunder never stands still. Always on the toes, always with one fist in front of
 * the chin, and faster than he can think.
 */
export const zunderTemperament: Temperament = {
  walk: {
    speed: 1.9,
    stride: 1.45,
    contact: 0.58,
    reach: 0.34,
    heelStrike: 0.05,
    pushOff: 0.75,
    lift: 0.16,
    kick: 0.04,
    width: 0.24,
    toesOut: 0.2,
    kneeOut: 0.35,
    crouch: 0.06,
    bounce: -0.055,
    stomp: 0.15,
    sway: 0.05,
    roll: 0.05,
    hipTwist: 0.16,
    chestTwist: 0.22,
    lean: 0.06,
    chestLean: 0.05,
    nod: -0.04,
    squash: 0,
    armJerk: 0.35,
    armDelay: 0.02,
    fistTurn: -1.2,
    crownTrail: 0.08,
    crownWhip: 0.16,
    coatTrail: 0,
    leftArm: {
      front: [
        [0.6, -0.65, 0.65],
        [-0.3, 0.6, 0.8],
      ],
      back: [
        [0.8, -0.75, -0.1],
        [-0.2, 0.25, 0.95],
      ],
    },
    rightArm: {
      front: [
        [0.65, -0.55, 0.55],
        [-0.25, 0.8, 0.65],
      ],
      back: [
        [0.85, -0.7, -0.25],
        [-0.15, 0.35, 0.9],
      ],
    },
  },
  run: {
    speed: 5,
    stride: 2.75,
    contact: 0.33,
    reach: 0.36,
    heelStrike: -0.05,
    pushOff: 0.95,
    lift: 0.2,
    kick: 0.22,
    width: 0.14,
    toesOut: 0.06,
    kneeOut: 0.12,
    crouch: 0.115,
    bounce: 0.1,
    stomp: 0.1,
    sway: 0.03,
    roll: 0.05,
    hipTwist: 0.22,
    chestTwist: 0.2,
    lean: 0.2,
    chestLean: 0.12,
    nod: 0.05,
    squash: 0.006,
    armJerk: 0.3,
    armDelay: 0.02,
    fistTurn: -1.2,
    crownTrail: 0.4,
    crownWhip: 0.25,
    coatTrail: 0,
    leftArm: {
      front: [
        [0.4, -0.5, 0.8],
        [-0.3, 0.75, 0.65],
      ],
      back: [
        [0.55, -0.6, -0.75],
        [0, -0.35, 0.85],
      ],
    },
    rightArm: {
      front: [
        [0.4, -0.5, 0.8],
        [-0.3, 0.75, 0.65],
      ],
      back: [
        [0.55, -0.6, -0.75],
        [0, -0.35, 0.85],
      ],
    },
  },
  brawl: zunderBrawl,
  riding: zunderRiding,
  sneak: zunderSneak,
  tugging: zunderTugging,
  breath: { depth: 0.012, seconds: 1.9 },
  bounce: { height: 0.075, perSecond: 1.9, sway: 0.05 },
  landing: { depth: 0.2, seconds: 0.05, squash: 0.012 },
  // Dodges something nobody else can see, and hits back twice.
  habits: {
    loopSeconds: 7,
    keys: [
      [0, {}],
      [2.4, {}],
      [
        2.75,
        {
          hips: [-0.12, -0.12, 0],
          tilt: [0.08, 0, -0.12],
          chest: [0.12, 0.2, -0.15],
          rightArm: drawnBack,
        },
      ],
      [
        3.05,
        {
          hips: [0.1, -0.1, 0.05],
          tilt: [0.08, 0, 0.1],
          chest: [0.1, -0.2, 0.12],
          leftArm: drawnBack,
          expression: "STRAINED",
        },
      ],
      [
        3.2,
        {
          hips: [0.05, -0.05, 0.1],
          tilt: [0.08, 0.12, 0],
          chest: [0.08, 0.35, 0],
          leftArm: punch,
          crown: [0.3, 0],
          expression: "STRAINED",
        },
      ],
      [
        3.42,
        {
          hips: [0, -0.06, 0.06],
          chest: [0.08, 0.1, 0],
          rightArm: drawnBack,
          expression: "STRAINED",
        },
      ],
      [
        3.56,
        {
          hips: [-0.03, -0.05, 0.12],
          tilt: [0.1, -0.15, 0],
          chest: [0.1, -0.45, 0],
          rightArm: punch,
          crown: [0.3, 0],
          expression: "STRAINED",
        },
      ],
      [3.95, {}],
    ],
  },
  // Pulls up both knees and hides behind both fists, like someone who dodges a
  // punch from below.
  jump: {
    keys: [
      [-0.12, {}],
      [
        -0.04,
        {
          hips: [0, -0.3, -0.03],
          tilt: [0.2, 0, 0],
          chest: [0.2, 0, 0],
          leftArm: [
            [0.6, -0.85, -0.3],
            [0.1, -0.3, 0.9],
          ],
          rightArm: [
            [0.6, -0.85, -0.3],
            [0.1, -0.3, 0.9],
          ],
          expression: "STRAINED",
        },
      ],
      [
        0.05,
        {
          tilt: [0.1, 0, 0],
          chest: [-0.12, 0.1, 0],
          leftArm: [
            [0.75, -0.25, 0.5],
            [-0.15, 0.8, 0.6],
          ],
          rightArm: [
            [0.8, -0.35, 0.35],
            [-0.15, 0.8, 0.6],
          ],
          leftFoot: [0.24, 0.04, -0.4, 1],
          rightFoot: [0.24, 0.1, -0.25, 0.9],
          crown: [0.4, 0],
          looseFeet: 0.3,
          expression: "STRAINED",
        },
      ],
      [
        0.27,
        {
          tilt: [0.12, 0, 0],
          chest: [0.32, 0.12, 0.06],
          leftArm: [
            [0.55, -0.6, 0.75],
            [-0.5, 0.85, 0.45],
          ],
          rightArm: [
            [0.6, -0.5, 0.7],
            [-0.45, 0.9, 0.35],
          ],
          leftFoot: [0.3, 0.52, 0.05, 0.55],
          rightFoot: [0.3, 0.6, 0.16, 0.35],
          crown: [-0.1, 0],
          looseFeet: 0.6,
          expression: "STRAINED",
        },
      ],
      [
        0.567,
        {
          hips: [0, -0.02, 0],
          tilt: [0.05, 0, 0],
          chest: [0.05, 0, 0],
          leftArm: [
            [0.9, -0.2, 0.3],
            [0, 0.5, 0.9],
          ],
          rightArm: [
            [0.9, -0.15, 0.2],
            [0, 0.55, 0.9],
          ],
          leftFoot: [0.32, 0, 0.05, 0.4],
          rightFoot: [0.32, 0, -0.08, 0.5],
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
          chest: [0.3, 0.1, 0],
          leftArm: [
            [0.35, -0.2, 0.9],
            [0.1, 0.1, 1],
          ],
          rightArm: [
            [0.35, -0.3, 0.9],
            [0.1, 0, 1],
          ],
          leftFoot: [0.3, 0, 0.3, -0.4],
          rightFoot: [0.3, 0.06, 0.1, -0.2],
          crown: [0.7, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.06, 0],
          chest: [-0.15, -0.25, 0.1],
          leftArm: [
            [0.9, 0.35, 0.2],
            [0.6, 0.7, 0.3],
          ],
          rightArm: [
            [0.8, -0.1, 0.6],
            [0.3, 0.5, 0.8],
          ],
          leftFoot: [0.34, 0.25, -0.2, 0.3],
          rightFoot: [0.3, 0, 0.26, -0.4],
          crown: [-0.6, 0.3],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.26,
        {
          hips: [0.05, -0.16, 0],
          chest: [0.05, 0.25, -0.12],
          leftArm: [
            [0.85, -0.1, -0.3],
            [0.7, 0.3, 0.2],
          ],
          rightArm: [
            [0.85, 0.5, 0.1],
            [0.5, 0.8, 0.2],
          ],
          leftFoot: [0.42, 0, -0.4, 0.4],
          rightFoot: [0.3, 0.2, -0.05, 0.4],
          crown: [0.4, -0.3],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.42,
        {
          hips: [0, -0.16, 0],
          tilt: [0.1, 0, 0],
          chest: [0.15, 0, 0],
          leftArm: [
            [0.8, -0.5, 0.3],
            [-0.1, 0.4, 0.9],
          ],
          rightArm: rightGuard,
          leftFoot: [0.4, 0, -0.2, 0.3],
          rightFoot: [0.36, 0, 0.15, 0],
          expression: "HIT",
        },
      ],
    ],
  },
  // Steps in and pushes with a straight arm, the shoulder right behind it.
  shove: {
    keys: [
      [
        0,
        {
          hips: [0, -0.1, -0.03],
          tilt: [0.08, -0.2, 0],
          chest: [0.05, -0.35, 0],
          leftArm: drawnBack,
          rightArm: rightGuard,
          expression: "STRAINED",
        },
      ],
      [
        0.07,
        {
          hips: [0, -0.2, 0.26],
          tilt: [0.25, 0.25, 0],
          chest: [0.12, 0.5, 0],
          leftArm: punch,
          rightArm: drawnBack,
          leftFoot: [0.22, 0, 0.5, 0],
          rightFoot: [0.3, 0, -0.42, 0.9],
          crown: [0.7, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.18,
        {
          hips: [0, -0.21, 0.28],
          tilt: [0.26, 0.28, 0],
          chest: [0.14, 0.52, 0],
          leftArm: punch,
          rightArm: drawnBack,
          leftFoot: [0.22, 0, 0.5, 0],
          rightFoot: [0.3, 0, -0.42, 0.95],
          crown: [-0.3, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.45,
        {
          hips: [0, -0.06, 0.04],
          tilt: [0.05, 0, 0],
          leftArm: leftGuard,
          rightArm: rightGuard,
          leftFoot: [0.34, 0, 0.18, 0.1],
          rightFoot: [0.38, 0, -0.1, 0.25],
        },
      ],
    ],
  },
  // Boxes against the air until the end.
  fall: {
    loopSeconds: 0.5,
    keys: [
      [
        0,
        {
          tilt: [-0.35, 0.1, 0.12],
          chest: [-0.05, 0.2, 0],
          leftArm: [
            [0.7, 0.75, 0.2],
            [0.3, 1, 0.1],
          ],
          rightArm: [
            [0.9, 0, 0.5],
            [0.5, 0.6, 0.7],
          ],
          leftFoot: [0.28, 0.5, 0.45, -0.2],
          rightFoot: [0.28, 0.12, -0.35, 0.8],
          crown: [-0.6, 0.2],
          looseFeet: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.25,
        {
          tilt: [-0.45, -0.1, -0.12],
          chest: [-0.05, -0.2, 0],
          leftArm: [
            [0.9, 0, 0.5],
            [0.5, 0.6, 0.7],
          ],
          rightArm: [
            [0.7, 0.75, 0.2],
            [0.3, 1, 0.1],
          ],
          leftFoot: [0.28, 0.12, -0.35, 0.8],
          rightFoot: [0.28, 0.5, 0.45, -0.2],
          crown: [-0.6, -0.2],
          looseFeet: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
  // Dances from foot to foot and hammers at the sky.
  cheer: {
    loopSeconds: 1.2,
    keys: [
      [
        0,
        {
          hips: [0.08, 0.02, 0],
          tilt: [-0.05, 0, 0.08],
          chest: [-0.15, 0.25, 0.05],
          leftArm: [
            [0.4, 1, 0.15],
            [0, 1, 0],
          ],
          rightArm: rightGuard,
          leftFoot: [0.34, 0.35, 0.2, 0.3],
          rightFoot: [0.28, 0, -0.05, 0.5],
          crown: [-0.35, -0.2],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.3,
        {
          hips: [0, -0.2, 0],
          tilt: [0.12, 0, 0],
          chest: [0.12, 0, 0],
          leftArm: [
            [0.8, -0.3, 0.3],
            [-0.2, 0.9, 0.4],
          ],
          rightArm: [
            [0.8, -0.5, -0.1],
            [-0.1, 0.9, 0.4],
          ],
          leftFoot: [0.34, 0, 0.1, 0.4],
          rightFoot: [0.34, 0, -0.05, 0.4],
          crown: [0.45, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.6,
        {
          hips: [-0.08, 0.02, 0],
          tilt: [-0.05, 0, -0.08],
          chest: [-0.15, -0.25, -0.05],
          leftArm: leftGuard,
          rightArm: [
            [0.4, 1, 0.15],
            [0, 1, 0],
          ],
          leftFoot: [0.28, 0, -0.05, 0.5],
          rightFoot: [0.34, 0.35, 0.2, 0.3],
          crown: [-0.35, 0.2],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.9,
        {
          hips: [0, -0.2, 0],
          tilt: [0.12, 0, 0],
          chest: [0.12, 0, 0],
          leftArm: [
            [0.8, -0.5, -0.1],
            [-0.1, 0.9, 0.4],
          ],
          rightArm: [
            [0.8, -0.3, 0.3],
            [-0.2, 0.9, 0.4],
          ],
          leftFoot: [0.34, 0, -0.05, 0.4],
          rightFoot: [0.34, 0, 0.1, 0.4],
          crown: [0.45, 0],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Stares at the ground, then throws a fist down and stamps.
  sulk: {
    loopSeconds: 3.4,
    keys: [
      [
        0,
        {
          hips: [0.05, -0.08, 0],
          tilt: [0.15, -0.15, 0.05],
          chest: [0.38, -0.1, 0.05],
          leftArm: hanging,
          rightArm: [
            [0.65, -0.85, -0.2],
            [-0.6, -0.6, 0.4],
          ],
          crown: [0.6, 0],
          expression: "SULKING",
        },
      ],
      [
        1.5,
        {
          hips: [0.03, -0.09, 0],
          tilt: [0.17, -0.2, 0.05],
          chest: [0.42, -0.15, 0.05],
          leftArm: hanging,
          rightArm: [
            [0.65, -0.85, -0.2],
            [-0.6, -0.6, 0.4],
          ],
          crown: [0.7, 0],
          expression: "SULKING",
        },
      ],
      [
        1.85,
        {
          hips: [0.08, -0.02, 0],
          tilt: [0.02, 0, 0.1],
          chest: [0.05, 0.1, 0],
          leftArm: [
            [0.7, 0.2, 0.4],
            [-0.1, 0.9, 0.3],
          ],
          rightArm: [
            [0.7, -0.8, -0.3],
            [0, -0.6, 0.5],
          ],
          leftFoot: [0.36, 0.3, 0.2, 0],
          crown: [-0.2, 0],
          expression: "STRAINED",
        },
      ],
      [
        2.02,
        {
          hips: [0, -0.16, 0.03],
          tilt: [0.22, 0, 0],
          chest: [0.32, -0.15, 0],
          leftArm: [
            [0.45, -0.9, 0.3],
            [0, -1, 0.3],
          ],
          rightArm: [
            [0.6, -0.85, -0.35],
            [0.1, -0.8, 0.3],
          ],
          leftFoot: [0.36, 0, 0.16, 0],
          crown: [0.9, 0],
          expression: "STRAINED",
        },
      ],
      [
        2.6,
        {
          hips: [0.03, -0.1, 0],
          tilt: [0.16, -0.08, 0.03],
          chest: [0.36, -0.1, 0],
          leftArm: hanging,
          rightArm: hanging,
          crown: [0.6, 0],
          expression: "SULKING",
        },
      ],
    ],
  },
  // On his toes even here, both fists up in case the canal hits first.
  surf: {
    loopSeconds: 1.1,
    keys: [
      [
        0,
        {
          hips: [0.05, -0.2, 0],
          tilt: [0.1, 0, 0.1],
          chest: [0.12, 0.15, 0],
          leftArm: [
            [0.75, -0.45, 0.5],
            [-0.2, 0.85, 0.6],
          ],
          rightArm: [
            [0.8, -0.35, 0.35],
            [0.1, 0.8, 0.6],
          ],
          leftFoot: [0.42, 0, 0.08, 0.1],
          rightFoot: [0.42, 0, -0.06, 0.2],
          crown: [-0.3, 0.1],
          expression: "STRAINED",
        },
      ],
      [
        0.28,
        {
          hips: [0, -0.3, 0],
          tilt: [0.16, 0, 0],
          chest: [0.16, 0, 0],
          leftArm: [
            [0.75, -0.55, 0.5],
            [-0.2, 0.8, 0.65],
          ],
          rightArm: [
            [0.8, -0.45, 0.35],
            [0.1, 0.75, 0.65],
          ],
          leftFoot: [0.42, 0, 0.08, 0],
          rightFoot: [0.42, 0, -0.06, 0],
          crown: [0.1, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.55,
        {
          hips: [-0.05, -0.2, 0],
          tilt: [0.1, 0, -0.1],
          chest: [0.12, -0.15, 0],
          leftArm: [
            [0.8, -0.35, 0.35],
            [0.1, 0.8, 0.6],
          ],
          rightArm: [
            [0.75, -0.45, 0.5],
            [-0.2, 0.85, 0.6],
          ],
          leftFoot: [0.42, 0, 0.08, 0.2],
          rightFoot: [0.42, 0, -0.06, 0.1],
          crown: [-0.3, -0.1],
          expression: "STRAINED",
        },
      ],
      [
        0.83,
        {
          hips: [0, -0.3, 0],
          tilt: [0.16, 0, 0],
          chest: [0.16, 0, 0],
          leftArm: [
            [0.8, -0.45, 0.35],
            [0.1, 0.75, 0.65],
          ],
          rightArm: [
            [0.75, -0.55, 0.5],
            [-0.2, 0.8, 0.65],
          ],
          leftFoot: [0.42, 0, 0.08, 0],
          rightFoot: [0.42, 0, -0.06, 0],
          crown: [0.1, 0],
          expression: "STRAINED",
        },
      ],
    ],
  },
  // Rolls under the punch, as in every one of his fights.
  duck: {
    keys: [
      [
        0,
        {
          hips: [0, -0.66, -0.25],
          tilt: [0.95, 0, 0],
          chest: [0.35, 0, 0],
          leftArm: [
            [0.6, 0.1, 0.8],
            [-0.5, 0.8, 0.3],
          ],
          rightArm: [
            [0.6, 0.1, 0.8],
            [-0.5, 0.8, 0.3],
          ],
          leftFoot: [0.44, 0, 0.12, 0],
          rightFoot: [0.44, 0, -0.1, 0.3],
          crown: [0.9, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.7, -0.28],
          tilt: [1, 0, 0],
          chest: [0.38, 0, 0],
          leftArm: [
            [0.6, 0.1, 0.8],
            [-0.5, 0.8, 0.3],
          ],
          rightArm: [
            [0.6, 0.1, 0.8],
            [-0.5, 0.8, 0.3],
          ],
          leftFoot: [0.44, 0, 0.12, 0],
          rightFoot: [0.44, 0, -0.1, 0.3],
          crown: [0.4, 0],
          expression: "STRAINED",
        },
      ],
    ],
  },
  handling: zunderHandling,
  haul: zunderHaul,
  reach: zunderReach,
  saw: zunderSaw,
  finale: zunderFinale,
  roll: zunderRoll,
};
