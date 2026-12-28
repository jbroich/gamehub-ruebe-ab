import { pulledDown, reachingUp, type Tugging } from "./tugging.ts";

/** Does this himself only because nobody is looking. */
export const baronTugging: Tugging = {
  tug: {
    loopSeconds: 1.1,
    keys: [
      [
        0,
        {
          hips: [0, 0, 0],
          tilt: [0, 0.04, 0],
          chest: [-0.05, 0.05, 0],
          leftArm: reachingUp,
          rightArm: reachingUp,
          leftFoot: [0.2, 0, 0.1, 0],
          rightFoot: [0.24, 0, -0.14, 0.2],
          crown: [0.05, 0],
          coatTrail: 0.1,
          expression: "STRAINED",
        },
      ],
      [
        0.42,
        {
          hips: [0.02, -0.1, -0.14],
          tilt: [-0.2, 0.08, 0.03],
          chest: [-0.12, 0.08, 0],
          leftArm: pulledDown,
          rightArm: pulledDown,
          leftFoot: [0.2, 0, 0.18, -0.1],
          rightFoot: [0.24, 0, -0.14, 0.05],
          crown: [-0.2, 0.05],
          coatTrail: 0.35,
          expression: "STRAINED",
        },
      ],
    ],
  },
};
