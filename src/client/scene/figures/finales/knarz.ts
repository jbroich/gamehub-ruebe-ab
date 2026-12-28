import type { LimbPose } from "../pose.ts";
import type { Finale } from "./finale.ts";

/** A crate fits between the fists, a bit above the brows. */
const lifting: LimbPose = [
  [0.3, 0.62, 0.72],
  [-0.5, 0.62, 0.45],
];
const crushing: LimbPose = [
  [0.05, 0.45, 0.85],
  [-0.95, 0.3, 0.25],
];
const flexing: LimbPose = [
  [0.95, 0.12, 0.1],
  [-0.05, 1, 0.12],
];
const bursting: LimbPose = [
  [0.95, 0.35, 0.05],
  [0.75, 0.75, 0.2],
];
/** Both fists in front of the belly, with everything he has. */
const pressing: LimbPose = [
  [0.7, -0.5, 0.45],
  [-0.8, -0.35, 0.6],
];
const hanging: LimbPose = [
  [0.5, -0.85, 0.35],
  [-0.1, -1, 0.25],
];
const wiping: LimbPose = [
  [0.05, -0.1, 0.95],
  [-0.9, 0.25, 0.3],
];
const shaking: LimbPose = [
  [0.75, 0.15, 0.55],
  [-0.1, 0.95, 0.4],
];

/** Lifts a crate, crushes it to splinters, and shows what he did it with. */
export const knarzFinale: Finale = {
  triumph: {
    keys: [
      [
        0,
        {
          hips: [0, -0.06, 0],
          chest: [-0.08, 0, 0],
          leftArm: lifting,
          rightArm: lifting,
          leftFoot: [0.5, 0, 0.06, 0],
          rightFoot: [0.5, 0, -0.04, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.5,
        {
          hips: [0, -0.1, 0],
          tilt: [-0.04, 0.03, 0],
          chest: [-0.1, 0.05, 0],
          leftArm: lifting,
          rightArm: lifting,
          leftFoot: [0.5, 0, 0.06, 0],
          rightFoot: [0.5, 0, -0.04, 0],
          swell: 0.02,
          crown: [-0.2, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.78,
        {
          hips: [0, -0.15, 0],
          tilt: [0.03, -0.04, 0],
          chest: [-0.02, -0.05, 0],
          leftArm: crushing,
          rightArm: crushing,
          leftFoot: [0.52, 0, 0.06, 0],
          rightFoot: [0.52, 0, -0.04, 0],
          swell: 0.04,
          crown: [0.4, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.98,
        {
          hips: [0, 0, 0],
          tilt: [-0.08, 0, 0],
          chest: [-0.16, 0, 0],
          leftArm: bursting,
          rightArm: bursting,
          leftFoot: [0.54, 0, 0.08, 0],
          rightFoot: [0.54, 0, -0.04, 0],
          swell: -0.03,
          crown: [-0.6, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        1.5,
        {
          hips: [0, -0.05, 0],
          tilt: [-0.04, 0.05, 0.03],
          chest: [-0.1, 0.1, 0],
          leftArm: flexing,
          rightArm: flexing,
          leftFoot: [0.54, 0, 0.08, 0],
          rightFoot: [0.54, 0, -0.04, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.2,
        {
          hips: [0, -0.05, 0],
          tilt: [-0.04, -0.05, -0.03],
          chest: [-0.1, -0.1, 0],
          leftArm: flexing,
          rightArm: flexing,
          leftFoot: [0.54, 0, 0.08, 0],
          rightFoot: [0.54, 0, -0.04, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        2.7,
        {
          hips: [0, -0.16, 0],
          tilt: [0.12, 0, 0],
          chest: [0.12, 0, 0],
          leftArm: pressing,
          rightArm: pressing,
          leftFoot: [0.54, 0, 0.08, 0],
          rightFoot: [0.54, 0, -0.04, 0],
          swell: 0.04,
          crown: [0.4, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        3.4,
        {
          hips: [0, -0.15, 0],
          tilt: [0.1, 0.06, 0],
          chest: [0.1, 0.06, 0],
          leftArm: pressing,
          rightArm: pressing,
          leftFoot: [0.54, 0, 0.08, 0],
          rightFoot: [0.54, 0, -0.04, 0],
          swell: 0.035,
          crown: [0.2, 0],
          expression: "TRIUMPHANT",
        },
      ],
      [
        3.9,
        {
          hips: [0, -0.03, 0],
          tilt: [-0.06, 0, 0],
          chest: [-0.12, 0, 0],
          leftArm: flexing,
          rightArm: flexing,
          leftFoot: [0.54, 0, 0.08, 0],
          rightFoot: [0.54, 0, -0.04, 0],
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Wipes it off like rain and threatens whoever is still out there.
  pelted: {
    keys: [
      [
        0,
        {
          hips: [0, -0.02, -0.03],
          tilt: [-0.12, 0.06, 0],
          chest: [-0.12, 0.05, 0],
          leftArm: hanging,
          rightArm: hanging,
          swell: 0.04,
          crown: [-0.5, 0],
          expression: "HIT",
        },
      ],
      [
        0.4,
        {
          hips: [0, -0.04, 0],
          tilt: [0.06, 0, 0],
          chest: [0.1, -0.15, 0],
          leftArm: hanging,
          rightArm: wiping,
          crown: [0.3, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.75,
        {
          hips: [0, -0.04, 0],
          tilt: [0.04, 0, 0],
          chest: [0.05, 0.2, 0],
          leftArm: hanging,
          rightArm: [
            [0.9, -0.2, 0.35],
            [0.8, -0.3, 0.5],
          ],
          expression: "STRAINED",
        },
      ],
      [
        1.05,
        {
          hips: [0, -0.02, 0.03],
          tilt: [0.08, 0.05, 0],
          chest: [0.02, 0.1, 0],
          leftArm: shaking,
          rightArm: hanging,
          expression: "HIT",
        },
      ],
      [
        1.25,
        {
          hips: [0, -0.05, 0.03],
          tilt: [0.12, 0.05, 0],
          chest: [0.08, 0.1, 0],
          leftArm: [
            [0.75, -0.05, 0.6],
            [-0.05, 0.85, 0.55],
          ],
          rightArm: hanging,
          expression: "STRAINED",
        },
      ],
      [
        1.45,
        {
          hips: [0, -0.02, 0.03],
          tilt: [0.08, 0.05, 0],
          chest: [0.02, 0.1, 0],
          leftArm: shaking,
          rightArm: hanging,
          expression: "HIT",
        },
      ],
    ],
  },
};
