import type { LimbPose } from "../pose.ts";
import type { Riding } from "./riding.ts";

/** One hand never leaves the lapel, unless something really happens. */
const onLapel: LimbPose = [
  [0.75, -0.65, -0.05],
  [-0.75, -0.45, 0.5],
];
export const baronRiding: Riding = {
  // Sits upright, as if it was a horse and he had paid for it.
  ride: {
    loopSeconds: 0.6,
    keys: [
      [
        0,
        {
          tilt: [-0.05, 0, 0.03],
          chest: [-0.03, 0.05, 0],
          leftArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          rightArm: onLapel,
          leftFoot: [0.68, 0.13, 0.16, 0.25],
          rightFoot: [0.68, 0.13, 0.08, 0.1],
          crown: [-0.2, 0.05],
          coatTrail: 0.6,
          expression: "CALM",
        },
      ],
      [
        0.3,
        {
          tilt: [0.03, 0, -0.03],
          chest: [-0.03, -0.03, 0],
          leftArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          rightArm: onLapel,
          leftFoot: [0.68, 0.13, 0.16, 0.25],
          rightFoot: [0.68, 0.13, 0.08, 0.1],
          crown: [0.15, -0.05],
          coatTrail: 0.8,
          expression: "CALM",
        },
      ],
    ],
  },
  // One hand is enough, the other one has better things to do.
  drive: {
    loopSeconds: 2.4,
    keys: [
      [
        0,
        {
          tilt: [-0.1, 0, 0.04],
          chest: [-0.02, 0.05, 0],
          leftArm: [
            [0.35, -0.6, 0.7],
            [-0.3, 0.15, 1],
          ],
          rightArm: onLapel,
          leftFoot: [0.3, 0.37, 0.67, -0.35],
          rightFoot: [0.3, 0.37, 0.62, -0.25],
          crown: [-0.1, 0.05],
          coatTrail: 0.2,
          expression: "CALM",
        },
      ],
      [
        1.2,
        {
          tilt: [-0.12, 0, -0.02],
          chest: [-0.02, -0.04, 0],
          leftArm: [
            [0.35, -0.5, 0.75],
            [-0.3, 0.2, 1],
          ],
          rightArm: onLapel,
          leftFoot: [0.3, 0.37, 0.67, -0.35],
          rightFoot: [0.3, 0.37, 0.62, -0.25],
          crown: [-0.15, -0.05],
          coatTrail: 0.3,
          expression: "CALM",
        },
      ],
    ],
  },
  // Rows with dignity. That is slower, but looks better.
  row: {
    keys: [
      [
        0,
        {
          tilt: [0.3, 0, 0],
          chest: [0.15, 0, 0],
          leftArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          rightArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          leftFoot: [0.3, 0.37, 0.67, -0.35],
          rightFoot: [0.3, 0.37, 0.62, -0.25],
          crown: [0.3, 0],
          coatTrail: 0.15,
          expression: "CALM",
        },
      ],
      [
        0.55,
        {
          tilt: [-0.03, 0, 0],
          chest: [0.05, 0, 0],
          leftArm: [
            [0.4, -0.55, 0.75],
            [-0.25, 0.05, 1],
          ],
          rightArm: [
            [0.4, -0.55, 0.75],
            [-0.25, 0.05, 1],
          ],
          leftFoot: [0.3, 0.37, 0.67, -0.35],
          rightFoot: [0.3, 0.37, 0.62, -0.25],
          crown: [-0.2, 0],
          coatTrail: 0.15,
          expression: "CALM",
        },
      ],
      [
        1,
        {
          tilt: [-0.25, 0, 0],
          chest: [-0.1, 0, 0],
          leftArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          rightArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          leftFoot: [0.3, 0.37, 0.67, -0.35],
          rightFoot: [0.3, 0.37, 0.62, -0.25],
          crown: [-0.4, 0],
          coatTrail: 0.15,
          expression: "STRAINED",
        },
      ],
    ],
  },
};
