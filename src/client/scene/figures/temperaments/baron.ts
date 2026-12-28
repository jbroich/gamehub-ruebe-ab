import { baronBrawl } from "../brawls/baron.ts";
import { baronRiding } from "../rides/baron.ts";
import { baronRoll } from "../rolls/baron.ts";
import { baronHandling } from "../handling/baron.ts";
import { baronFinale } from "../finales/baron.ts";
import { baronHaul } from "../hauls/baron.ts";
import { baronTugging } from "../tugging/baron.ts";
import type { LimbPose } from "../pose.ts";
import { baronReach } from "../reaches/baron.ts";
import { baronSaw } from "../saws/baron.ts";
import { baronSneak } from "../sneaks/baron.ts";
import type { Temperament } from "../temperament.ts";

/** One hand never leaves the lapel, unless something really happens. */
const onLapel: LimbPose = [
  [0.75, -0.65, -0.05],
  [-0.75, -0.45, 0.5],
];
/** Straight ahead, although the shoulder is turned in behind the hand. */
const stiffArm: LimbPose = [
  [0.52, -0.12, 0.85],
  [0.42, 0.05, 0.9],
];
const hanging: LimbPose = [
  [0.45, -0.95, 0.05],
  [0.02, -1, 0.2],
];

/**
 * Baron does not walk, he appears. The upper body floats along as if it had
 * nothing to do with the legs, and even when he runs, it looks like he could.
 */
export const baronTemperament: Temperament = {
  walk: {
    speed: 1.7,
    stride: 1.5,
    contact: 0.64,
    reach: 0.4,
    heelStrike: 0.28,
    pushOff: 0.5,
    lift: 0.05,
    kick: 0,
    width: 0.17,
    toesOut: 0.3,
    kneeOut: 0.2,
    crouch: 0.04,
    bounce: -0.012,
    stomp: 0,
    sway: 0.03,
    roll: 0.025,
    hipTwist: 0.14,
    chestTwist: -0.06,
    lean: -0.05,
    chestLean: -0.02,
    nod: 0,
    squash: 0,
    armJerk: 0,
    armDelay: 0.08,
    fistTurn: -1.2,
    crownTrail: 0.05,
    crownWhip: 0.04,
    coatTrail: 0.25,
    leftArm: {
      front: [
        [0.45, -0.95, 0.25],
        [0, -0.95, 0.4],
      ],
      back: [
        [0.45, -0.95, -0.25],
        [0.05, -1, 0.05],
      ],
    },
    rightArm: { front: onLapel, back: onLapel },
  },
  run: {
    speed: 5,
    stride: 3,
    contact: 0.36,
    reach: 0.4,
    heelStrike: 0.2,
    pushOff: 0.8,
    lift: 0.15,
    kick: 0.1,
    width: 0.13,
    toesOut: 0.15,
    kneeOut: 0.12,
    crouch: 0.095,
    bounce: 0.03,
    stomp: 0,
    sway: 0.02,
    roll: 0.03,
    hipTwist: 0.2,
    chestTwist: -0.08,
    lean: 0.1,
    chestLean: -0.02,
    nod: 0.015,
    squash: 0,
    armJerk: 0,
    armDelay: 0.08,
    fistTurn: -1.2,
    crownTrail: 0.25,
    crownWhip: 0.08,
    coatTrail: 0.85,
    leftArm: {
      front: [
        [0.5, -0.8, 0.45],
        [-0.15, -0.25, 0.95],
      ],
      back: [
        [0.55, -0.8, -0.55],
        [0.05, -0.85, 0.1],
      ],
    },
    rightArm: {
      front: [
        [0.75, -0.6, 0.05],
        [-0.75, -0.4, 0.55],
      ],
      back: [
        [0.75, -0.7, -0.1],
        [-0.75, -0.45, 0.5],
      ],
    },
  },
  brawl: baronBrawl,
  riding: baronRiding,
  sneak: baronSneak,
  tugging: baronTugging,
  breath: { depth: 0.012, seconds: 4.6 },
  landing: { depth: 0.12, seconds: 0.08, squash: 0 },
  // Looks at his nails, then straightens the collar.
  habits: {
    loopSeconds: 13,
    keys: [
      [0, {}],
      [3, {}],
      [
        4,
        {
          hips: [0.03, 0, 0],
          tilt: [0, -0.04, 0.02],
          chest: [0.08, -0.16, 0.02],
          leftArm: [
            [0.6, -0.75, 0.45],
            [-0.35, 0.75, 0.75],
          ],
          wrists: [0.4, 0],
        },
      ],
      [
        4.7,
        {
          hips: [0.03, 0, 0],
          tilt: [0, -0.04, 0.02],
          chest: [0.1, -0.2, 0.03],
          leftArm: [
            [0.55, -0.7, 0.5],
            [-0.4, 0.8, 0.7],
          ],
          wrists: [0, 0],
        },
      ],
      [
        5.6,
        {
          hips: [0.03, 0, 0],
          tilt: [0, -0.04, 0.02],
          chest: [0.08, -0.16, 0.02],
          leftArm: [
            [0.6, -0.75, 0.45],
            [-0.35, 0.75, 0.75],
          ],
          wrists: [0.4, 0],
        },
      ],
      [6.5, {}],
      [8.5, {}],
      [
        9.1,
        {
          chest: [-0.06, 0.08, 0],
          leftArm: [
            [0.7, -0.55, 0.45],
            [-0.6, 0.35, 0.65],
          ],
          rightArm: [
            [0.7, -0.55, 0.45],
            [-0.6, 0.35, 0.65],
          ],
        },
      ],
      [
        9.6,
        {
          chest: [-0.1, -0.05, 0],
          leftArm: [
            [0.8, -0.5, 0.35],
            [-0.5, 0.2, 0.7],
          ],
          rightArm: [
            [0.8, -0.5, 0.35],
            [-0.5, 0.2, 0.7],
          ],
          swell: 0.01,
        },
      ],
      [10.6, {}],
    ],
  },
  jump: {
    keys: [
      [-0.12, {}],
      [
        -0.04,
        {
          hips: [0, -0.2, -0.02],
          tilt: [0.08, 0, 0],
          chest: [0.06, 0, 0],
          leftArm: [
            [0.6, -0.8, -0.35],
            [0.1, -0.8, 0.2],
          ],
          rightArm: onLapel,
        },
      ],
      [
        0.05,
        {
          tilt: [0.06, 0, 0],
          chest: [-0.06, 0, 0],
          leftArm: [
            [0.85, -0.3, 0.1],
            [0.3, 0.1, 0.6],
          ],
          rightArm: [
            [0.8, -0.4, 0.05],
            [-0.2, 0.2, 0.6],
          ],
          leftFoot: [0.16, 0.05, -0.35, 0.95],
          rightFoot: [0.18, 0.2, 0.08, 0.3],
          crown: [0.3, 0],
          looseFeet: 0.3,
          coatTrail: 0,
        },
      ],
      [
        0.27,
        {
          tilt: [0.02, 0, 0],
          chest: [0.03, 0, 0],
          leftArm: [
            [0.8, 0.55, 0.05],
            [0.45, 0.95, 0.15],
          ],
          rightArm: [
            [0.85, 0.4, 0.05],
            [0.45, 0.9, 0.2],
          ],
          leftFoot: [0.2, 0.28, -0.35, 0.9],
          rightFoot: [0.2, 0.4, 0.3, -0.15],
          crown: [-0.1, 0],
          looseFeet: 0.6,
          coatTrail: 0.7,
          expression: "HIT",
        },
      ],
      [
        0.567,
        {
          hips: [0, -0.02, 0],
          tilt: [0.02, 0, 0],
          leftArm: [
            [0.9, 0.35, 0],
            [0.6, 0.7, 0.2],
          ],
          rightArm: [
            [0.9, 0.3, 0],
            [0.6, 0.7, 0.2],
          ],
          leftFoot: [0.22, 0, 0.04, 0.25],
          rightFoot: [0.24, 0, -0.04, 0.3],
          crown: [-0.3, 0],
          coatTrail: 1,
          expression: "HIT",
        },
      ],
    ],
  },
  stagger: {
    keys: [
      [
        0,
        {
          chest: [0.22, 0, 0],
          leftArm: [
            [0.45, -0.4, 0.8],
            [0.1, 0, 1],
          ],
          rightArm: [
            [0.5, -0.4, 0.8],
            [0.1, 0, 1],
          ],
          leftFoot: [0.2, 0, 0.26, -0.35],
          rightFoot: [0.22, 0.04, 0.1, -0.2],
          crown: [0.4, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.05, 0],
          chest: [-0.08, 0.15, 0.05],
          leftArm: [
            [0.9, 0.1, 0.4],
            [0.55, 0.6, 0.5],
          ],
          rightArm: [
            [0.85, -0.2, 0.5],
            [0.4, 0.4, 0.8],
          ],
          leftFoot: [0.26, 0.14, -0.15, 0.3],
          rightFoot: [0.22, 0, 0.22, -0.35],
          crown: [-0.3, 0.15],
          coatTrail: 0.3,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.26,
        {
          hips: [0.02, -0.12, 0],
          chest: [0.04, -0.12, -0.06],
          leftArm: [
            [0.9, -0.2, 0.1],
            [0.6, 0.35, 0.4],
          ],
          rightArm: [
            [0.9, 0.2, 0.3],
            [0.5, 0.65, 0.5],
          ],
          leftFoot: [0.34, 0, -0.3, 0.3],
          rightFoot: [0.24, 0.12, -0.05, 0.3],
          crown: [0.2, -0.1],
          coatTrail: 0.3,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.42,
        {
          hips: [0, -0.1, 0],
          chest: [0.08, 0, 0],
          leftArm: [
            [0.7, -0.75, 0.2],
            [0.1, -0.5, 0.7],
          ],
          rightArm: [
            [0.75, -0.6, 0.15],
            [-0.5, -0.2, 0.75],
          ],
          leftFoot: [0.32, 0, -0.12, 0.2],
          rightFoot: [0.28, 0, 0.1, 0],
          coatTrail: 0.1,
          expression: "HIT",
        },
      ],
    ],
  },
  // One stiff arm is enough. He does not even look at who is at the other end.
  shove: {
    keys: [
      [
        0,
        {
          hips: [0, -0.04, -0.03],
          tilt: [0, -0.12, 0],
          chest: [-0.04, -0.2, 0],
          leftArm: [
            [0.6, -0.65, -0.25],
            [-0.05, 0.25, 1],
          ],
          rightArm: onLapel,
          hasOpenHands: true,
          wrists: [-0.7, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.08,
        {
          hips: [0, -0.12, 0.17],
          tilt: [0.1, 0.18, 0],
          chest: [-0.05, 0.3, 0.06],
          leftArm: stiffArm,
          rightArm: onLapel,
          leftFoot: [0.18, 0, 0.36, 0],
          rightFoot: [0.24, 0, -0.26, 0.6],
          crown: [0.35, 0],
          coatTrail: 0.3,
          hasOpenHands: true,
          wrists: [-1.2, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.22,
        {
          hips: [0, -0.12, 0.19],
          tilt: [0.1, 0.2, 0],
          chest: [-0.06, 0.32, 0.08],
          leftArm: stiffArm,
          rightArm: onLapel,
          leftFoot: [0.18, 0, 0.36, 0],
          rightFoot: [0.24, 0, -0.26, 0.6],
          crown: [-0.1, 0],
          coatTrail: 0.5,
          hasOpenHands: true,
          wrists: [-1.2, -2.9],
          expression: "STRAINED",
        },
      ],
      [
        0.45,
        {
          hips: [0, -0.03, 0.03],
          chest: [0, 0.05, 0],
          leftArm: [
            [0.5, -0.9, 0.25],
            [-0.05, -0.7, 0.6],
          ],
          rightArm: onLapel,
          leftFoot: [0.24, 0, 0.12, 0],
          rightFoot: [0.3, 0, -0.03, 0.15],
        },
      ],
    ],
  },
  // The coat fills with air, and he looks for something to hold on to.
  fall: {
    loopSeconds: 0.9,
    keys: [
      [
        0,
        {
          tilt: [-0.15, 0, 0.08],
          chest: [-0.05, 0.1, 0],
          leftArm: [
            [0.8, 0.6, 0.2],
            [0.4, 0.95, 0.2],
          ],
          rightArm: [
            [0.9, 0.25, 0.3],
            [0.5, 0.8, 0.4],
          ],
          leftFoot: [0.2, 0.22, 0.28, -0.1],
          rightFoot: [0.2, 0.1, -0.24, 0.7],
          crown: [-0.4, 0.1],
          coatTrail: 1,
          looseFeet: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.45,
        {
          tilt: [-0.22, 0, -0.08],
          chest: [-0.05, -0.1, 0],
          leftArm: [
            [0.9, 0.25, 0.3],
            [0.5, 0.8, 0.4],
          ],
          rightArm: [
            [0.8, 0.6, 0.2],
            [0.4, 0.95, 0.2],
          ],
          leftFoot: [0.2, 0.1, -0.24, 0.7],
          rightFoot: [0.2, 0.22, 0.28, -0.1],
          crown: [-0.4, -0.1],
          coatTrail: 1.15,
          looseFeet: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
  // Spreads his arms as if the market already belonged to him, then clenches
  // one fist around it.
  cheer: {
    loopSeconds: 3.2,
    keys: [
      [
        0,
        {
          tilt: [-0.08, 0, 0],
          chest: [-0.12, 0, 0],
          leftArm: [
            [0.95, -0.05, 0.3],
            [0.8, 0.4, 0.4],
          ],
          rightArm: [
            [0.95, -0.05, 0.3],
            [0.8, 0.4, 0.4],
          ],
          crown: [-0.15, 0],
          coatTrail: 0.35,
          hasOpenHands: true,
          wrists: [-0.5, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.9,
        {
          tilt: [-0.1, 0.05, 0],
          chest: [-0.14, 0.06, 0],
          leftArm: [
            [0.95, 0.1, 0.3],
            [0.8, 0.55, 0.35],
          ],
          rightArm: [
            [0.95, 0.05, 0.3],
            [0.8, 0.5, 0.35],
          ],
          crown: [-0.15, 0],
          coatTrail: 0.45,
          hasOpenHands: true,
          wrists: [-0.6, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.4,
        {
          hips: [0, -0.03, 0],
          chest: [0.02, 0.12, 0],
          leftArm: [
            [0.75, 0, 0.6],
            [-0.2, 0.95, 0.35],
          ],
          rightArm: onLapel,
          coatTrail: 0.1,
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.65,
        {
          hips: [0, -0.07, 0],
          chest: [0.12, 0.18, 0],
          leftArm: [
            [0.75, -0.4, 0.6],
            [-0.25, 0.8, 0.5],
          ],
          rightArm: onLapel,
          crown: [0.25, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.4,
        {
          chest: [-0.04, 0.1, 0],
          leftArm: [
            [0.75, -0.3, 0.55],
            [-0.2, 0.9, 0.4],
          ],
          rightArm: onLapel,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Hides his face in one hand, because this is beneath him.
  sulk: {
    loopSeconds: 4.4,
    keys: [
      [
        0,
        {
          hips: [0.02, -0.04, 0],
          tilt: [0.08, 0, 0.02],
          chest: [0.24, 0.1, 0],
          leftArm: [
            [0.45, -0.95, 0.1],
            [0.05, -1, 0.1],
          ],
          rightArm: [
            [0.55, -0.35, 0.85],
            [-0.75, 0.75, 0.3],
          ],
          crown: [0.3, 0],
          hasOpenHands: true,
          wrists: [0.35, 0],
          expression: "SULKING",
        },
      ],
      [
        1.4,
        {
          hips: [0.02, -0.05, 0],
          tilt: [0.08, 0, 0.02],
          chest: [0.28, -0.1, 0],
          leftArm: [
            [0.45, -0.95, 0.1],
            [0.05, -1, 0.1],
          ],
          rightArm: [
            [0.55, -0.35, 0.85],
            [-0.75, 0.75, 0.3],
          ],
          crown: [0.35, 0.1],
          hasOpenHands: true,
          wrists: [0.35, 0],
          expression: "SULKING",
        },
      ],
      [
        2.4,
        {
          hips: [0.02, -0.05, 0],
          tilt: [0.08, 0, 0.02],
          chest: [0.28, 0.12, 0],
          leftArm: [
            [0.45, -0.95, 0.1],
            [0.05, -1, 0.1],
          ],
          rightArm: [
            [0.55, -0.35, 0.85],
            [-0.75, 0.75, 0.3],
          ],
          crown: [0.35, -0.1],
          hasOpenHands: true,
          wrists: [0.35, 0],
          expression: "SULKING",
        },
      ],
      [
        3.4,
        {
          hips: [0.02, -0.03, 0],
          tilt: [0.05, 0, 0.02],
          chest: [0.16, 0, 0],
          leftArm: hanging,
          rightArm: [
            [0.6, -0.5, 0.7],
            [-0.6, 0.45, 0.7],
          ],
          crown: [0.2, 0],
          hasOpenHands: true,
          wrists: [0.2, 0],
          expression: "SULKING",
        },
      ],
    ],
  },
  // Stands there as if the cover was a balcony. Only the coat takes part.
  surf: {
    loopSeconds: 3,
    keys: [
      [
        0,
        {
          hips: [0.03, -0.12, 0],
          tilt: [-0.03, 0, 0.05],
          chest: [-0.03, 0.05, 0],
          leftArm: [
            [0.95, -0.2, 0],
            [0.7, -0.3, 0.45],
          ],
          rightArm: onLapel,
          leftFoot: [0.38, 0, 0.1, 0],
          rightFoot: [0.38, 0, -0.08, 0],
          crown: [-0.2, 0.05],
          coatTrail: 0.75,
        },
      ],
      [
        1.5,
        {
          hips: [-0.03, -0.14, 0],
          tilt: [-0.03, 0, -0.05],
          chest: [-0.03, -0.05, 0],
          leftArm: [
            [0.95, 0.05, 0],
            [0.75, 0.05, 0.45],
          ],
          rightArm: onLapel,
          leftFoot: [0.38, 0, 0.1, 0],
          rightFoot: [0.38, 0, -0.08, 0],
          crown: [-0.25, -0.05],
          coatTrail: 0.95,
        },
      ],
    ],
  },
  // Bowing is out of the question, so he leans back.
  duck: {
    keys: [
      [
        0,
        {
          hips: [0, -0.5, 0.38],
          tilt: [-1.02, 0, 0],
          chest: [-0.22, 0, 0],
          leftArm: [
            [0.95, 0.15, -0.3],
            [0.8, 0.45, -0.2],
          ],
          rightArm: onLapel,
          leftFoot: [0.4, 0, 0.18, 0],
          rightFoot: [0.4, 0, 0.02, 0],
          crown: [-0.5, 0],
          coatTrail: 0.5,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.14,
        {
          hips: [0, -0.52, 0.4],
          tilt: [-1.08, 0, 0],
          chest: [-0.24, 0, 0],
          leftArm: [
            [0.95, 0.15, -0.3],
            [0.8, 0.45, -0.2],
          ],
          rightArm: onLapel,
          leftFoot: [0.4, 0, 0.18, 0],
          rightFoot: [0.4, 0, 0.02, 0],
          crown: [-0.2, 0],
          coatTrail: 0.4,
          hasOpenHands: true,
          expression: "CALM",
        },
      ],
    ],
  },
  handling: baronHandling,
  haul: baronHaul,
  reach: baronReach,
  saw: baronSaw,
  finale: baronFinale,
  roll: baronRoll,
};
