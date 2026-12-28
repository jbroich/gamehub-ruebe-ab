import { pulledDown, reachingUp, type Tugging } from "./tugging.ts";

/** Whatever hangs there gives up before he does. */
export const knarzTugging: Tugging = {
  tug: {
    loopSeconds: 0.9,
    keys: [
      [
        0,
        {
          hips: [0, -0.04, 0],
          tilt: [-0.02, 0, 0],
          chest: [0, 0, 0],
          leftArm: reachingUp,
          rightArm: reachingUp,
          leftFoot: [0.44, 0, 0.14, 0],
          rightFoot: [0.46, 0, -0.16, 0.2],
          crown: [0.1, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.34,
        {
          hips: [0, -0.13, -0.16],
          tilt: [-0.24, 0.06, 0.03],
          chest: [-0.1, 0.05, 0],
          leftArm: pulledDown,
          rightArm: pulledDown,
          leftFoot: [0.44, 0, 0.2, -0.1],
          rightFoot: [0.46, 0, -0.16, 0.05],
          crown: [-0.3, 0.05],
          expression: "STRAINED",
        },
      ],
    ],
  },
};
