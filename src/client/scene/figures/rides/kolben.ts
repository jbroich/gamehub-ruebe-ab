import type { LimbPose } from "../pose.ts";
import type { Riding } from "./riding.ts";

const nearQuiff: LimbPose = [
  [0.75, 0.65, 0.2],
  [-0.55, 0.8, 0.2],
];
const onHip: LimbPose = [
  [0.85, -0.7, -0.2],
  [-0.75, -0.55, 0.35],
];
export const kolbenRiding: Riding = {
  // One hand for the rat, one for the crowd.
  ride: {
    loopSeconds: 0.52,
    keys: [
      [
        0,
        {
          tilt: [0.1, 0, 0.08],
          chest: [0, 0.1, 0],
          leftArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          rightArm: [
            [0.9, 0.45, 0.15],
            [0.35, 1, 0.2],
          ],
          leftFoot: [0.68, 0.16, 0.16, 0.25],
          rightFoot: [0.68, 0.16, 0.08, 0.1],
          crown: [-0.35, 0.1],
          pendulum: [0.2, 0.2],
          coatTrail: 0.4,
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.26,
        {
          tilt: [-0.02, 0, -0.06],
          chest: [-0.06, -0.08, 0],
          leftArm: [
            [0.3, -0.75, 0.7],
            [-0.35, -0.35, 1],
          ],
          rightArm: nearQuiff,
          leftFoot: [0.68, 0.16, 0.16, 0.25],
          rightFoot: [0.68, 0.16, 0.08, 0.1],
          crown: [0.25, -0.1],
          pendulum: [0.05, -0.2],
          coatTrail: 0.6,
          hasOpenHands: true,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Leans back, elbow out, and enjoys being seen.
  drive: {
    loopSeconds: 1.6,
    keys: [
      [
        0,
        {
          tilt: [-0.14, 0, 0.06],
          chest: [0.05, 0.1, 0],
          leftArm: [
            [0.35, -0.6, 0.7],
            [-0.3, 0.15, 1],
          ],
          rightArm: onHip,
          leftFoot: [0.27, 0.42, 0.72, -0.35],
          rightFoot: [0.27, 0.42, 0.66, -0.25],
          crown: [-0.15, 0.1],
          pendulum: [0, 0.1],
          coatTrail: 0.2,
          expression: "TRIUMPHANT",
        },
      ],
      [
        0.8,
        {
          tilt: [-0.16, 0, 0.02],
          chest: [0.03, -0.04, 0],
          leftArm: [
            [0.35, -0.5, 0.7],
            [-0.3, 0.25, 1],
          ],
          rightArm: onHip,
          leftFoot: [0.27, 0.42, 0.72, -0.35],
          rightFoot: [0.27, 0.42, 0.66, -0.25],
          crown: [-0.1, -0.05],
          pendulum: [0, -0.1],
          coatTrail: 0.3,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
  // Flexes at the end of every stroke, in case somebody looks.
  row: {
    keys: [
      [
        0,
        {
          tilt: [0.42, 0, 0],
          chest: [0.15, 0, 0],
          leftArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          rightArm: [
            [0.22, -0.35, 1],
            [-0.18, -0.1, 1],
          ],
          leftFoot: [0.27, 0.42, 0.72, -0.35],
          rightFoot: [0.27, 0.42, 0.66, -0.25],
          crown: [0.3, 0],
          pendulum: [0.1, 0],
          coatTrail: 0.15,
          expression: "STRAINED",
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
          leftFoot: [0.27, 0.42, 0.72, -0.35],
          rightFoot: [0.27, 0.42, 0.66, -0.25],
          crown: [-0.2, 0],
          pendulum: [0.1, 0],
          coatTrail: 0.15,
          expression: "STRAINED",
        },
      ],
      [
        1,
        {
          tilt: [-0.38, 0, 0],
          chest: [-0.1, 0, 0],
          leftArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          rightArm: [
            [0.75, -0.6, -0.35],
            [-0.55, 0.35, 0.8],
          ],
          leftFoot: [0.27, 0.42, 0.72, -0.35],
          rightFoot: [0.27, 0.42, 0.66, -0.25],
          crown: [-0.4, 0],
          pendulum: [0.1, 0],
          coatTrail: 0.15,
          expression: "TRIUMPHANT",
        },
      ],
    ],
  },
};
