import { pulledDown, reachingUp, type Tugging } from "./tugging.ts";

/** Hangs on to it with everything there is, which is not much. */
export const splitterTugging: Tugging = {
  tug: {
    loopSeconds: 0.7,
    keys: [
      [
        0,
        {
          hips: [0.03, 0.03, 0.03],
          tilt: [-0.05, 0, 0.04],
          chest: [-0.06, 0, 0.03],
          leftArm: reachingUp,
          rightArm: reachingUp,
          leftFoot: [0.22, 0.03, 0.16, 0.4],
          rightFoot: [0.24, 0.02, -0.12, 0.6],
          crown: [0.35, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.27,
        {
          hips: [-0.04, -0.2, -0.22],
          tilt: [-0.36, 0.05, -0.05],
          chest: [-0.18, 0.05, -0.05],
          leftArm: pulledDown,
          rightArm: pulledDown,
          leftFoot: [0.24, 0, 0.28, -0.3],
          rightFoot: [0.26, 0, 0.02, 0],
          crown: [-0.6, 0.1],
          expression: "STRAINED",
        },
      ],
    ],
  },
};
