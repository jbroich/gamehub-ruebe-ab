import type { LimbPose } from "../pose.ts";
import { pulledDown, reachingUp, type Tugging } from "./tugging.ts";

const atHerSide: LimbPose = [
  [0.55, -0.85, 0.15],
  [0.12, -1, 0.2],
];

/** One hand at the sausage, the other one never lets go of the bag. */
export const lockeTugging: Tugging = {
  tug: {
    loopSeconds: 0.84,
    keys: [
      [
        0,
        {
          hips: [0, 0.01, 0.02],
          tilt: [-0.02, -0.08, 0],
          chest: [-0.05, -0.1, 0],
          leftArm: atHerSide,
          rightArm: reachingUp,
          leftFoot: [0.24, 0, 0.1, 0],
          rightFoot: [0.26, 0, -0.1, 0.2],
          crown: [0.08, 0],
          pendulum: [0.2, 0],
          expression: "STRAINED",
        },
      ],
      [
        0.32,
        {
          hips: [0.02, -0.09, -0.12],
          tilt: [-0.22, -0.14, 0.03],
          chest: [-0.1, -0.16, 0],
          leftArm: atHerSide,
          rightArm: pulledDown,
          leftFoot: [0.24, 0, 0.16, -0.1],
          rightFoot: [0.26, 0, -0.12, 0.05],
          crown: [-0.12, 0],
          pendulum: [-0.5, 0],
          expression: "STRAINED",
        },
      ],
    ],
  },
};
