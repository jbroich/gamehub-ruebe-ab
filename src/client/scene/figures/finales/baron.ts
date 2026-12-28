import type { LimbPose } from "../pose.ts";
import type { Finale } from "./finale.ts";

const onLapel: LimbPose = [
  [0.75, -0.65, -0.05],
  [-0.75, -0.45, 0.5],
];
/** Holds the coat shut in front. */
const closing: LimbPose = [
  [0.55, -0.75, 0.45],
  [-0.85, 0.1, 0.5],
];
const flung: LimbPose = [
  [0.95, 0.1, -0.05],
  [0.95, 0.15, 0.1],
];
const lowered: LimbPose = [
  [0.85, -0.55, 0],
  [0.6, -0.7, 0.25],
];
/** With a coin on the thumb. */
const flicking: LimbPose = [
  [0.6, -0.7, 0.45],
  [-0.05, 0.25, 0.95],
];
const flicked: LimbPose = [
  [0.65, -0.6, 0.45],
  [0, 0.6, 0.85],
];
const inDisbelief: LimbPose = [
  [0.65, -0.75, 0.25],
  [0.35, 0.05, 0.95],
];
const shielding: LimbPose = [
  [0.4, 0.05, 0.85],
  [-0.75, 0.6, 0.35],
];
const narrow = {
  leftFoot: [0.22, 0, 0.1, 0],
  rightFoot: [0.3, 0, -0.06, 0],
} as const;

/** Lets the coat fly, and flips a coin as if he had known it all along. */
export const baronFinale: Finale = {
  triumph: {
    keys: [
      [
        0,
        {
          ...narrow,
          tilt: [0.1, 0.12, 0],
          chest: [0.2, 0.1, 0],
          leftArm: closing,
          rightArm: closing,
          crown: [0.15, 0],
          expression: "CALM",
        },
      ],
      [
        0.4,
        {
          ...narrow,
          hips: [0, -0.05, 0],
          tilt: [0.1, 0.12, 0],
          chest: [0.22, 0.12, 0],
          leftArm: closing,
          rightArm: closing,
          crown: [0.15, 0],
          expression: "CALM",
        },
      ],
      [
        0.62,
        {
          ...narrow,
          hips: [0, 0.02, 0],
          tilt: [-0.12, 0, 0],
          chest: [-0.16, 0, 0],
          leftArm: flung,
          rightArm: flung,
          crown: [-0.3, 0],
          coatTrail: 1.5,
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.05,
        {
          ...narrow,
          tilt: [-0.1, 0.03, 0],
          chest: [-0.14, 0, 0],
          leftArm: flung,
          rightArm: flung,
          coatTrail: 1.15,
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.5,
        {
          ...narrow,
          tilt: [-0.08, -0.03, 0],
          chest: [-0.12, 0, 0],
          leftArm: lowered,
          rightArm: lowered,
          coatTrail: 1.35,
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.95,
        {
          ...narrow,
          tilt: [-0.04, 0.1, 0],
          chest: [-0.04, 0.12, 0],
          leftArm: flicking,
          rightArm: onLapel,
          coatTrail: 0.75,
          expression: "CALM",
        },
      ],
      [
        2.15,
        {
          ...narrow,
          tilt: [-0.06, 0.1, 0],
          chest: [-0.1, 0.12, 0],
          leftArm: flicked,
          rightArm: onLapel,
          crown: [-0.1, 0],
          coatTrail: 0.95,
          expression: "CALM",
        },
      ],
      [
        3,
        {
          ...narrow,
          tilt: [-0.06, 0.1, 0],
          chest: [-0.12, 0.1, 0],
          leftArm: flicked,
          rightArm: onLapel,
          coatTrail: 0.7,
          expression: "CALM",
        },
      ],
      [
        3.15,
        {
          ...narrow,
          hips: [0, -0.02, 0],
          tilt: [-0.05, 0.1, 0],
          chest: [-0.06, 0.12, 0],
          leftArm: flicking,
          rightArm: onLapel,
          coatTrail: 0.95,
          expression: "TRIUMPHANT",
        },
      ],
      [
        4,
        {
          ...narrow,
          tilt: [-0.08, 0.06, 0],
          chest: [-0.1, 0.08, 0],
          leftArm: lowered,
          rightArm: onLapel,
          coatTrail: 0.75,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Raises an arm too late, and cannot believe what happened to the coat.
  pelted: {
    keys: [
      [
        0,
        {
          tilt: [-0.12, -0.08, 0],
          chest: [-0.12, -0.1, 0],
          leftArm: inDisbelief,
          rightArm: onLapel,
          crown: [-0.4, 0],
          coatTrail: 0.3,
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        0.3,
        {
          tilt: [-0.04, 0.1, 0],
          chest: [0.05, 0.2, 0],
          leftArm: shielding,
          rightArm: onLapel,
          coatTrail: 0.4,
          expression: "HIT",
        },
      ],
      [
        0.75,
        {
          chest: [0.28, 0, 0],
          leftArm: inDisbelief,
          rightArm: inDisbelief,
          crown: [0.3, 0],
          hasOpenHands: true,
          expression: "HIT",
        },
      ],
      [
        1.35,
        {
          chest: [0.3, 0.08, 0],
          leftArm: [
            [0.35, -0.6, 0.75],
            [-0.85, 0.05, 0.5],
          ],
          rightArm: inDisbelief,
          crown: [0.3, 0],
          hasOpenHands: true,
          expression: "SULKING",
        },
      ],
    ],
  },
};
