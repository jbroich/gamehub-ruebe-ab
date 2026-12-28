import { pulledDown, reachingUp, type Tugging } from "./tugging.ts";

/** Fast and furious, as if that ever helped. */
export const zunderTugging: Tugging = {
  tug: {
    loopSeconds: 0.52,
    keys: [
      [
        0,
        {
          hips: [0.03, 0.02, 0.02],
          tilt: [-0.04, 0.05, 0],
          chest: [-0.04, 0.05, 0],
          leftArm: reachingUp,
          rightArm: reachingUp,
          leftFoot: [0.28, 0.02, 0.16, 0.2],
          rightFoot: [0.3, 0, -0.18, 0.5],
          crown: [0.2, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.2,
        {
          hips: [-0.03, -0.14, -0.16],
          tilt: [-0.3, -0.05, -0.05],
          chest: [-0.12, -0.1, 0],
          leftArm: pulledDown,
          rightArm: pulledDown,
          leftFoot: [0.28, 0, 0.2, -0.2],
          rightFoot: [0.3, 0, -0.18, 0.1],
          crown: [-0.35, 0],
          expression: "STRAINED",
        },
      ],
    ],
  },
};
