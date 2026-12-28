import type { ClipPlan, Sketch } from "./clip.ts";

const strained: Sketch = {
  hips: [0, -0.1, 0.04],
  tilt: [0.34, 0, 0],
  chest: [0.16, 0, 0],
  leftArm: [
    [0.22, -0.3, 0.92],
    [-0.02, -0.12, 1],
  ],
  rightArm: [
    [0.22, -0.3, 0.92],
    [-0.02, -0.12, 1],
  ],
  crown: [0.2, 0],
  hasOpenHands: true,
  expression: "STRAINED",
};

/**
 * With both hands and the whole weight against something that does not want to
 * move. The feet look for a hold, one after the other, wherever that leads. A
 * heavy pipe asks nobody about their temperament, so all of them do it alike.
 */
export const pushClip: ClipPlan = {
  loopSeconds: 1,
  keys: [
    [
      0,
      {
        ...strained,
        leftFoot: [0.36, 0, -0.42, 0.55],
        rightFoot: [0.36, 0, 0.02, 0],
      },
    ],
    [
      0.25,
      {
        ...strained,
        tilt: [0.37, 0.05, 0.03],
        leftFoot: [0.36, 0.12, -0.2, 0.3],
        rightFoot: [0.36, 0, -0.2, 0.25],
      },
    ],
    [
      0.5,
      {
        ...strained,
        leftFoot: [0.36, 0, 0.02, 0],
        rightFoot: [0.36, 0, -0.42, 0.55],
      },
    ],
    [
      0.75,
      {
        ...strained,
        tilt: [0.37, -0.05, -0.03],
        leftFoot: [0.36, 0, -0.2, 0.25],
        rightFoot: [0.36, 0.12, -0.2, 0.3],
      },
    ],
  ],
};
