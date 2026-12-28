import { kolbenBrawl } from "../brawls/kolben.ts";
import { kolbenRiding } from "../rides/kolben.ts";
import { kolbenRoll } from "../rolls/kolben.ts";
import { kolbenHandling } from "../handling/kolben.ts";
import { kolbenFinale } from "../finales/kolben.ts";
import { kolbenHaul } from "../hauls/kolben.ts";
import { kolbenTugging } from "../tugging/kolben.ts";
import type { LimbPose } from "../pose.ts";
import { kolbenReach } from "../reaches/kolben.ts";
import { kolbenSaw } from "../saws/kolben.ts";
import { kolbenSneak } from "../sneaks/kolben.ts";
import type { Temperament } from "../temperament.ts";

/** The hand lies on the quiff, whatever happens to the rest of him. */
const onQuiff: LimbPose = [
  [0.6, 0.8, 0.15],
  [-0.77, 0.64, 0.13],
];
const nearQuiff: LimbPose = [
  [0.75, 0.65, 0.2],
  [-0.55, 0.8, 0.2],
];
const onHip: LimbPose = [
  [0.85, -0.7, -0.2],
  [-0.75, -0.55, 0.35],
];
/** Both hands pull at the jacket, right below the collar. */
const onJacket: LimbPose = [
  [0.8, -0.6, 0.15],
  [-0.7, 0.05, 0.7],
];
const flexing: LimbPose = [
  [0.85, -0.35, 0.1],
  [0.35, 0.9, 0.35],
];
/** As far down as the shin of a leg that is pulled up. */
const holdingFoot: LimbPose = [
  [0.35, -0.85, 0.45],
  [-0.45, -0.7, 0.6],
];
const thrownBack: LimbPose = [
  [0.75, -0.45, -0.7],
  [0.05, -0.6, -0.8],
];

/**
 * Kolben walks as if there was music, and as if all of it was about him. The
 * shoulders lead and the rest may follow. One wrong word is enough, though.
 */
export const kolbenTemperament: Temperament = {
  walk: {
    speed: 1.9,
    stride: 1.75,
    contact: 0.6,
    reach: 0.4,
    heelStrike: 0.3,
    pushOff: 0.65,
    lift: 0.13,
    kick: 0.03,
    width: 0.22,
    toesOut: 0.42,
    kneeOut: 0.4,
    crouch: 0.045,
    bounce: -0.05,
    stomp: 0.3,
    sway: 0.08,
    roll: 0.09,
    hipTwist: 0.2,
    chestTwist: 0.24,
    lean: -0.05,
    chestLean: -0.05,
    nod: -0.045,
    squash: 0,
    armJerk: 0.15,
    armDelay: 0.09,
    fistTurn: -1.2,
    crownTrail: 0.08,
    crownWhip: 0.26,
    coatTrail: 0.2,
    pendulum: { trail: -0.05, withArm: 0, withStep: 0.08, sideways: 0.2 },
    leftArm: {
      front: [
        [0.8, -0.6, 0.45],
        [-0.3, -0.45, 0.8],
      ],
      back: [
        [0.85, -0.6, -0.4],
        [0.15, -0.9, 0.2],
      ],
    },
    rightArm: {
      front: [
        [0.8, -0.6, 0.45],
        [-0.3, -0.45, 0.8],
      ],
      back: [
        [0.85, -0.6, -0.4],
        [0.15, -0.9, 0.2],
      ],
    },
  },
  run: {
    speed: 5,
    stride: 3.1,
    contact: 0.34,
    reach: 0.42,
    heelStrike: 0.18,
    pushOff: 0.9,
    lift: 0.2,
    kick: 0.2,
    width: 0.16,
    toesOut: 0.2,
    kneeOut: 0.25,
    crouch: 0.115,
    bounce: 0.075,
    stomp: 0.3,
    sway: 0.05,
    roll: 0.07,
    hipTwist: 0.24,
    chestTwist: 0.26,
    lean: 0.08,
    chestLean: -0.08,
    nod: -0.04,
    squash: 0,
    armJerk: 0.25,
    armDelay: 0.05,
    fistTurn: -1.2,
    crownTrail: 0.4,
    crownWhip: 0.35,
    coatTrail: 0.75,
    pendulum: { trail: -0.05, withArm: 0, withStep: 0.16, sideways: 0.16 },
    leftArm: {
      front: [
        [0.7, -0.45, 0.7],
        [-0.45, 0.45, 0.8],
      ],
      back: [
        [0.8, -0.5, -0.65],
        [0.1, -0.7, 0.45],
      ],
    },
    rightArm: {
      front: [
        [0.7, -0.45, 0.7],
        [-0.45, 0.45, 0.8],
      ],
      back: [
        [0.8, -0.5, -0.65],
        [0.1, -0.7, 0.45],
      ],
    },
  },
  brawl: kolbenBrawl,
  riding: kolbenRiding,
  sneak: kolbenSneak,
  tugging: kolbenTugging,
  breath: { depth: 0.016, seconds: 2.6 },
  landing: { depth: 0.16, seconds: 0.06, squash: 0.01 },
  // Holds his rings into the light and rubs them on the jacket. Then he makes
  // sure that the quiff is still there.
  habits: {
    loopSeconds: 13,
    keys: [
      [0, {}],
      [2, {}],
      [
        2.8,
        {
          hips: [0.05, -0.01, 0],
          tilt: [0, -0.06, 0.04],
          chest: [-0.08, -0.16, -0.08],
          leftArm: [
            [0.55, -0.25, 0.8],
            [0.1, 0.6, 0.8],
          ],
          rightArm: onHip,
          crown: [-0.15, 0],
          hasOpenHands: true,
          wrists: [-0.5, -3],
          pendulum: [0, -0.1],
        },
      ],
      [
        3.7,
        {
          hips: [0.05, -0.01, 0],
          tilt: [0, -0.06, 0.04],
          chest: [-0.04, -0.2, 0.08],
          leftArm: [
            [0.55, -0.2, 0.8],
            [0.05, 0.65, 0.75],
          ],
          rightArm: onHip,
          crown: [-0.05, 0.1],
          hasOpenHands: true,
          wrists: [-0.35, -3],
          pendulum: [0, -0.1],
          expression: "TRIUMPHANT",
        },
      ],
      [
        4.4,
        {
          hips: [0.03, 0, 0],
          chest: [0.04, -0.05, 0],
          leftArm: [
            [0.75, -0.75, 0.25],
            [-0.7, 0.25, 0.65],
          ],
          rightArm: onHip,
        },
      ],
      [
        4.65,
        {
          hips: [0.03, 0, 0],
          chest: [0.04, 0.03, 0],
          leftArm: [
            [0.75, -0.65, 0.3],
            [-0.7, 0.45, 0.6],
          ],
          rightArm: onHip,
        },
      ],
      [
        4.9,
        {
          hips: [0.03, 0, 0],
          chest: [0.04, -0.05, 0],
          leftArm: [
            [0.75, -0.75, 0.25],
            [-0.7, 0.25, 0.65],
          ],
          rightArm: onHip,
        },
      ],
      [
        5.15,
        {
          hips: [0.03, 0, 0],
          chest: [0.04, 0.03, 0],
          leftArm: [
            [0.75, -0.65, 0.3],
            [-0.7, 0.45, 0.6],
          ],
          rightArm: onHip,
        },
      ],
      [6, {}],
      [7.8, {}],
      [
        8.5,
        {
          hips: [-0.05, 0, 0],
          tilt: [0, 0.05, -0.04],
          chest: [-0.03, 0.12, 0.05],
          rightArm: nearQuiff,
          hasOpenHands: true,
          wrists: [0.2, 0],
        },
      ],
      [
        8.75,
        {
          hips: [-0.05, 0, 0],
          tilt: [0, 0.05, -0.04],
          chest: [0.02, 0.12, 0.05],
          rightArm: onQuiff,
          crown: [-0.35, 0],
          hasOpenHands: true,
          wrists: [0.2, 0],
        },
      ],
      [
        9.05,
        {
          hips: [-0.05, 0, 0],
          tilt: [0, 0.05, -0.04],
          chest: [-0.02, 0.12, 0.05],
          rightArm: nearQuiff,
          crown: [0.15, 0],
          hasOpenHands: true,
          wrists: [0.2, 0],
        },
      ],
      [
        9.35,
        {
          hips: [-0.05, 0, 0],
          tilt: [0, 0.05, -0.04],
          chest: [0.02, 0.12, 0.05],
          rightArm: onQuiff,
          crown: [-0.35, 0],
          hasOpenHands: true,
          wrists: [0.2, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [10.2, { crown: [0.1, 0], chest: [-0.06, 0, 0] }],
      [10.8, {}],
    ],
  },
  // One hand is for the balance, the other one for the hair.
  jump: {
    keys: [
      [-0.12, {}],
      [
        -0.04,
        {
          hips: [0, -0.24, -0.02],
          tilt: [0.12, 0, 0],
          chest: [0.1, 0, 0],
          leftArm: thrownBack,
          rightArm: nearQuiff,
          crown: [0.3, 0],
          hasOpenHands: true,
        },
      ],
      [
        0.05,
        {
          tilt: [0.04, 0, 0],
          chest: [-0.14, 0.1, 0],
          leftArm: [
            [0.9, -0.35, 0.15],
            [0.4, 0.55, 0.6],
          ],
          rightArm: onQuiff,
          leftFoot: [0.22, 0.12, 0.05, 0.3],
          rightFoot: [0.24, 0.03, -0.3, 0.95],
          crown: [0.35, 0],
          coatTrail: 0.1,
          pendulum: [0.1, 0],
          looseFeet: 0.3,
          hasOpenHands: true,
        },
      ],
      [
        0.27,
        {
          tilt: [-0.05, 0, 0],
          chest: [-0.08, 0.16, 0.05],
          leftArm: [
            [0.95, -0.1, 0],
            [0.3, 0.95, 0.2],
          ],
          rightArm: onQuiff,
          leftFoot: [0.24, 0.42, 0.34, -0.15],
          rightFoot: [0.24, 0.24, -0.38, 0.95],
          crown: [-0.1, 0],
          coatTrail: 0.6,
          pendulum: [0.4, 0.1],
          looseFeet: 0.6,
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.567,
        {
          hips: [0, -0.03, 0],
          tilt: [0.03, 0, 0],
          leftArm: [
            [0.95, 0, 0],
            [0.45, 0.85, 0.25],
          ],
          rightArm: onQuiff,
          leftFoot: [0.26, 0, 0.16, -0.1],
          rightFoot: [0.28, 0, -0.14, 0.35],
          crown: [-0.4, 0],
          coatTrail: 0.9,
          pendulum: [0.5, 0],
          hasOpenHands: true,
        },
      ],
    ],
  },
  // First the quiff, then the balance.
  stagger: {
    keys: [
      [
        0,
        {
          chest: [0.26, 0, 0],
          leftArm: [
            [0.45, -0.3, 0.85],
            [0.1, 0.1, 1],
          ],
          rightArm: [
            [0.45, -0.3, 0.85],
            [0.1, 0.1, 1],
          ],
          leftFoot: [0.24, 0, 0.28, -0.35],
          rightFoot: [0.26, 0.05, 0.1, -0.2],
          crown: [0.35, 0],
          pendulum: [0.5, 0],
          burst: 0.12,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.12,
        {
          hips: [0, -0.05, 0],
          chest: [-0.12, -0.2, 0.08],
          leftArm: [
            [0.9, 0.3, 0.3],
            [0.6, 0.7, 0.4],
          ],
          rightArm: [
            [0.85, 0.4, 0.3],
            [0.05, 0.95, 0.3],
          ],
          leftFoot: [0.3, 0.2, -0.18, 0.3],
          rightFoot: [0.26, 0, 0.24, -0.35],
          crown: [-0.7, 0.3],
          coatTrail: 0.4,
          pendulum: [0.6, 0.3],
          burst: 0.42,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.26,
        {
          hips: [0.04, -0.15, 0],
          chest: [0.06, 0.18, -0.1],
          leftArm: nearQuiff,
          rightArm: onQuiff,
          leftFoot: [0.36, 0, -0.35, 0.35],
          rightFoot: [0.28, 0.16, -0.05, 0.35],
          crown: [0.2, -0.2],
          pendulum: [0.3, -0.3],
          burst: 0.72,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.42,
        {
          hips: [0, -0.12, 0],
          chest: [0.12, 0, 0],
          leftArm: onQuiff,
          rightArm: onQuiff,
          leftFoot: [0.34, 0, -0.16, 0.25],
          rightFoot: [0.32, 0, 0.12, 0],
          crown: [0.15, 0],
          pendulum: [0.2, 0.1],
          burst: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
  // Rams somebody with his chest. The hands are too good for that.
  shove: {
    keys: [
      [
        0,
        {
          hips: [0, -0.1, -0.08],
          tilt: [0.05, 0, 0],
          chest: [0.18, 0, 0],
          leftArm: onJacket,
          rightArm: onJacket,
          crown: [0.3, 0],
          burst: 0.1,
          expression: "STRAINED",
        },
      ],
      [
        0.08,
        {
          hips: [0, -0.13, 0.34],
          tilt: [0.02, 0.12, 0],
          chest: [-0.2, 0.08, 0],
          leftArm: thrownBack,
          rightArm: thrownBack,
          leftFoot: [0.2, 0, 0.5, 0],
          rightFoot: [0.26, 0, -0.34, 0.85],
          crown: [-0.6, 0],
          coatTrail: 0.5,
          pendulum: [0.5, 0],
          burst: 0.3,
          expression: "STRAINED",
        },
      ],
      [
        0.2,
        {
          hips: [0, -0.14, 0.37],
          tilt: [0.05, 0.14, 0],
          chest: [-0.16, 0.1, 0],
          leftArm: thrownBack,
          rightArm: thrownBack,
          leftFoot: [0.2, 0, 0.5, 0],
          rightFoot: [0.26, 0, -0.34, 0.9],
          crown: [0.25, 0],
          coatTrail: 0.3,
          pendulum: [0.2, 0.1],
          burst: 0.6,
          expression: "STRAINED",
        },
      ],
      [
        0.45,
        {
          hips: [0, -0.04, 0.06],
          chest: [-0.06, 0, 0],
          leftArm: onJacket,
          rightArm: onJacket,
          leftFoot: [0.26, 0, 0.18, 0],
          rightFoot: [0.3, 0, -0.08, 0.2],
          burst: 1,
        },
      ],
    ],
  },
  // Whatever waits down there, the hair has to look good.
  fall: {
    loopSeconds: 0.6,
    keys: [
      [
        0,
        {
          tilt: [-0.25, 0.06, 0.1],
          chest: [0.05, 0.1, 0],
          leftArm: onQuiff,
          rightArm: [
            [0.7, 0.75, 0.1],
            [-0.7, 0.7, 0.2],
          ],
          leftFoot: [0.24, 0.45, 0.42, -0.2],
          rightFoot: [0.24, 0.08, -0.4, 0.9],
          crown: [-0.5, 0.15],
          coatTrail: 1,
          pendulum: [0.6, 0.2],
          looseFeet: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.3,
        {
          tilt: [-0.32, -0.06, -0.1],
          chest: [0.05, -0.1, 0],
          leftArm: [
            [0.7, 0.75, 0.1],
            [-0.7, 0.7, 0.2],
          ],
          rightArm: onQuiff,
          leftFoot: [0.24, 0.08, -0.4, 0.9],
          rightFoot: [0.24, 0.45, 0.42, -0.2],
          crown: [-0.5, -0.15],
          coatTrail: 1.15,
          pendulum: [0.7, -0.2],
          looseFeet: 1,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
    ],
  },
  // Pulls at his jacket and shows himself to both sides. Then he jumps for joy
  // and has to look after his hair again.
  cheer: {
    loopSeconds: 3,
    keys: [
      [
        0,
        {
          hips: [0.07, -0.03, 0],
          tilt: [0, 0.16, 0.06],
          chest: [-0.14, 0.24, -0.06],
          leftArm: onJacket,
          rightArm: onJacket,
          crown: [-0.2, 0.1],
          pendulum: [0, 0.15],
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.5,
        {
          hips: [-0.07, -0.03, 0],
          tilt: [0, -0.16, -0.06],
          chest: [-0.14, -0.24, 0.06],
          leftArm: onJacket,
          rightArm: onJacket,
          crown: [-0.2, -0.1],
          pendulum: [0, -0.15],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1,
        {
          hips: [0, -0.24, -0.02],
          tilt: [0.14, 0, 0],
          chest: [0.12, 0, 0],
          leftArm: [
            [0.8, -0.65, -0.3],
            [0, 0.3, 0.95],
          ],
          rightArm: [
            [0.8, -0.65, -0.3],
            [0, 0.3, 0.95],
          ],
          leftFoot: [0.3, 0, 0.06, 0],
          rightFoot: [0.3, 0, -0.04, 0],
          crown: [0.3, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.25,
        {
          hips: [0, 0.2, 0],
          tilt: [-0.1, 0, 0],
          chest: [-0.18, 0, 0],
          leftArm: [
            [0.85, 0.5, 0.1],
            [0.3, 1, 0.1],
          ],
          rightArm: [
            [0.85, 0.5, 0.1],
            [0.3, 1, 0.1],
          ],
          leftFoot: [0.36, 0.34, 0.05, 0.5],
          rightFoot: [0.36, 0.26, -0.2, 0.8],
          crown: [0.2, 0],
          coatTrail: 0.4,
          pendulum: [0.4, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.55,
        {
          hips: [0, -0.2, 0],
          tilt: [0.1, 0, 0],
          chest: [0.12, 0, 0],
          leftArm: flexing,
          rightArm: flexing,
          leftFoot: [0.34, 0, 0.08, 0],
          rightFoot: [0.34, 0, -0.06, 0],
          crown: [0.35, 0],
          pendulum: [0.1, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2,
        {
          hips: [0, -0.03, 0],
          chest: [-0.05, 0, 0],
          leftArm: onQuiff,
          rightArm: onQuiff,
          crown: [-0.25, 0],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.35,
        {
          hips: [0, -0.03, 0],
          chest: [-0.02, 0, 0],
          leftArm: nearQuiff,
          rightArm: nearQuiff,
          crown: [0.1, 0],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Even the quiff hangs. He has to kick something, but hits the ground.
  sulk: {
    loopSeconds: 4.6,
    keys: [
      [
        0,
        {
          hips: [0.05, -0.03, 0],
          tilt: [0.02, -0.35, 0.04],
          chest: [0.14, -0.2, 0.05],
          leftArm: onHip,
          rightArm: onHip,
          leftFoot: [0.24, 0, -0.06, 0],
          rightFoot: [0.28, 0, 0.12, 0],
          crown: [-0.35, 0.55],
          expression: "SULKING",
        },
      ],
      [
        1.5,
        {
          hips: [0.05, -0.05, 0],
          tilt: [0.03, -0.38, 0.04],
          chest: [0.18, -0.24, 0.05],
          leftArm: onHip,
          rightArm: onHip,
          leftFoot: [0.24, 0, -0.06, 0],
          rightFoot: [0.28, 0, 0.12, 0],
          crown: [-0.4, 0.65],
          expression: "SULKING",
        },
      ],
      [
        1.8,
        {
          hips: [-0.1, -0.06, -0.04],
          tilt: [0.05, 0.1, -0.05],
          chest: [0.12, 0.2, 0],
          leftArm: [
            [0.8, -0.2, 0.5],
            [0, 0.8, 0.6],
          ],
          rightArm: thrownBack,
          leftFoot: [0.2, 0, 0, 0],
          rightFoot: [0.26, 0.24, -0.5, 0.9],
          crown: [0.2, 0.2],
          expression: "STRAINED",
        },
      ],
      [
        1.98,
        {
          hips: [-0.1, -0.08, 0.05],
          tilt: [-0.1, -0.2, -0.05],
          chest: [0.1, -0.25, 0],
          leftArm: thrownBack,
          rightArm: [
            [0.7, -0.3, 0.6],
            [0, 0.6, 0.8],
          ],
          leftFoot: [0.2, 0, 0, 0],
          rightFoot: [0.2, 0.02, 0.55, 0.5],
          crown: [-0.5, 0],
          coatTrail: 0.4,
          pendulum: [0.5, 0],
          burst: 0.1,
          expression: "STRAINED",
        },
      ],
      [
        2.3,
        {
          hips: [-0.1, 0.03, -0.06],
          tilt: [0.02, 0, -0.08],
          chest: [0.3, 0, 0],
          leftArm: holdingFoot,
          rightArm: holdingFoot,
          leftFoot: [0.14, 0.1, 0, 0.5],
          rightFoot: [0.12, 0.6, 0.4, 0.2],
          crown: [0.3, -0.2],
          pendulum: [0.2, 0],
          hasOpenHands: true,
          burst: 0.55,
          expression: "HIT",
        },
      ],
      [
        2.5,
        {
          hips: [-0.1, -0.1, -0.06],
          tilt: [0.05, 0.04, -0.08],
          chest: [0.32, 0.05, 0],
          leftArm: holdingFoot,
          rightArm: holdingFoot,
          leftFoot: [0.14, 0, 0, 0],
          rightFoot: [0.12, 0.52, 0.4, 0.2],
          crown: [-0.2, -0.1],
          pendulum: [0.3, 0],
          hasOpenHands: true,
          burst: 1,
          expression: "HIT",
        },
      ],
      [
        2.68,
        {
          hips: [-0.1, 0.02, -0.06],
          tilt: [0.03, 0.02, -0.08],
          chest: [0.3, 0.02, 0],
          leftArm: holdingFoot,
          rightArm: holdingFoot,
          leftFoot: [0.14, 0.08, 0, 0.5],
          rightFoot: [0.12, 0.58, 0.4, 0.2],
          crown: [0.3, -0.1],
          pendulum: [0.2, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        3.5,
        {
          hips: [0, -0.06, 0],
          tilt: [0.06, -0.15, 0],
          chest: [0.18, -0.15, 0.03],
          leftArm: onHip,
          rightArm: onHip,
          leftFoot: [0.24, 0, -0.06, 0],
          rightFoot: [0.28, 0, 0.12, 0],
          crown: [-0.2, 0.35],
          expression: "SULKING",
        },
      ],
    ],
  },
  // Was born for this. One hand shows the way, the other one holds the quiff.
  surf: {
    loopSeconds: 1.8,
    keys: [
      [
        0,
        {
          hips: [0.05, -0.2, 0],
          tilt: [0, 0, 0.1],
          chest: [-0.05, 0.1, 0.05],
          leftArm: [
            [1, 0.1, 0.1],
            [0.95, 0.25, 0.25],
          ],
          rightArm: nearQuiff,
          leftFoot: [0.46, 0, 0.1, 0],
          rightFoot: [0.44, 0, -0.08, 0.1],
          crown: [-0.3, 0.1],
          coatTrail: 0.5,
          pendulum: [0.1, 0.15],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.9,
        {
          hips: [-0.03, -0.28, 0],
          tilt: [0, 0, -0.02],
          chest: [-0.02, 0.02, -0.05],
          leftArm: [
            [1, -0.1, 0.15],
            [0.95, 0.05, 0.3],
          ],
          rightArm: nearQuiff,
          leftFoot: [0.46, 0, 0.1, 0],
          rightFoot: [0.44, 0, -0.08, 0.1],
          crown: [-0.35, -0.05],
          coatTrail: 0.65,
          pendulum: [0.05, -0.15],
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Limbo, with one hand on the quiff. Some things are holy.
  duck: {
    keys: [
      [
        0,
        {
          hips: [0, -0.6, 0.4],
          tilt: [-1.05, 0, 0],
          chest: [-0.25, 0, 0],
          leftArm: [
            [0.95, 0.2, 0.1],
            [0.9, 0.35, 0.2],
          ],
          rightArm: onQuiff,
          leftFoot: [0.44, 0, 0.2, 0],
          rightFoot: [0.44, 0, 0, 0],
          crown: [-0.4, 0],
          coatTrail: 0.3,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.14,
        {
          hips: [0, -0.64, 0.42],
          tilt: [-1.12, 0, 0],
          chest: [-0.27, 0, 0],
          leftArm: [
            [0.95, 0.2, 0.1],
            [0.9, 0.35, 0.2],
          ],
          rightArm: onQuiff,
          leftFoot: [0.44, 0, 0.2, 0],
          rightFoot: [0.44, 0, 0, 0],
          crown: [-0.15, 0],
          coatTrail: 0.3,
          hasOpenHands: true,
          expression: "STRAINED",
        },
      ],
    ],
  },
  handling: kolbenHandling,
  haul: kolbenHaul,
  reach: kolbenReach,
  saw: kolbenSaw,
  finale: kolbenFinale,
  roll: kolbenRoll,
};
