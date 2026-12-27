/**
 * Points from one joint to the next. On both sides of the body, a positive `x`
 * points away from it.
 */
export type Direction = readonly [x: number, y: number, z: number];

/** Upper arm and forearm, or thigh and shin. */
export type LimbPose = readonly [upper: Direction, lower: Direction];

export type Mood = "GRIM" | "SHOUTING";

export interface Pose {
  readonly leftArm: LimbPose;
  readonly rightArm: LimbPose;
  readonly leftLeg: LimbPose;
  readonly rightLeg: LimbPose;
  /** How far the figure leans forward, as an angle. */
  readonly lean: number;
  /** In the air, the feet do not have to touch the ground. */
  readonly isAirborne: boolean;
  readonly hasOpenHands: boolean;
  readonly mood: Mood;
}

/** Everyone stands in their own way, so a stance belongs to its figure. */
export type Stance = Pick<
  Pose,
  "leftArm" | "rightArm" | "leftLeg" | "rightLeg"
>;

export function standIn(stance: Stance): Pose {
  return {
    ...stance,
    lean: 0,
    isAirborne: false,
    hasOpenHands: false,
    mood: "GRIM",
  };
}

/** Swings the left arm forward. The other step is the mirror image. */
export const run: Pose = {
  leftArm: [
    [0.35, -0.75, 0.7],
    [-0.2, 0.55, 0.85],
  ],
  rightArm: [
    [0.45, -0.7, -0.75],
    [0.05, -0.55, 0.55],
  ],
  leftLeg: [
    [0.12, -0.75, -0.6],
    [0.05, -0.35, -1],
  ],
  rightLeg: [
    [0.12, -0.55, 0.95],
    [0, -1, 0.05],
  ],
  lean: 0.24,
  isAirborne: false,
  hasOpenHands: false,
  mood: "GRIM",
};

export function mirror(pose: Pose): Pose {
  return {
    ...pose,
    leftArm: pose.rightArm,
    rightArm: pose.leftArm,
    leftLeg: pose.rightLeg,
    rightLeg: pose.leftLeg,
  };
}

export const leap: Pose = {
  leftArm: [
    [0.7, 0.7, 0.2],
    [0.25, 1, 0.2],
  ],
  rightArm: [
    [0.85, 0.1, -0.3],
    [0.6, 0.6, 0.3],
  ],
  leftLeg: [
    [0.3, -0.35, 0.95],
    [0.05, -0.9, 0.1],
  ],
  rightLeg: [
    [0.25, -0.85, -0.55],
    [0.1, -0.35, -1],
  ],
  lean: 0.12,
  isAirborne: true,
  hasOpenHands: true,
  mood: "SHOUTING",
};

export const flail: Pose = {
  leftArm: [
    [0.8, 0.6, 0.3],
    [0.3, 1, 0.3],
  ],
  rightArm: [
    [0.85, 0.45, 0.3],
    [0.55, 0.9, 0.2],
  ],
  leftLeg: [
    [0.3, -0.6, 0.8],
    [0.1, -0.9, -0.4],
  ],
  rightLeg: [
    [0.35, -0.85, -0.35],
    [0.1, -0.4, -0.95],
  ],
  lean: -0.2,
  isAirborne: false,
  hasOpenHands: true,
  mood: "SHOUTING",
};
