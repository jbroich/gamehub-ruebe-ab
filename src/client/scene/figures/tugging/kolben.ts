import { pulledDown, reachingUp, type Tugging } from "./tugging.ts";

/** Pulls for the audience first, and for the sausage second. */
export const kolbenTugging: Tugging = {
  tug: {
    loopSeconds: 0.76,
    keys: [
      [
        0,
        {
          hips: [0.04, 0.01, 0.02],
          tilt: [-0.03, 0.1, 0.03],
          chest: [-0.05, 0.1, 0.04],
          leftArm: reachingUp,
          rightArm: reachingUp,
          leftFoot: [0.3, 0, 0.16, 0.1],
          rightFoot: [0.34, 0, -0.14, 0.4],
          crown: [0.25, 0.05],
          expression: "STRAINED",
        },
      ],
      [
        0.29,
        {
          hips: [-0.02, -0.13, -0.15],
          tilt: [-0.27, 0, -0.04],
          chest: [-0.12, 0, -0.05],
          leftArm: pulledDown,
          rightArm: pulledDown,
          leftFoot: [0.3, 0, 0.22, -0.2],
          rightFoot: [0.34, 0, -0.14, 0.1],
          crown: [-0.4, -0.05],
          expression: "STRAINED",
        },
      ],
    ],
  },
};
