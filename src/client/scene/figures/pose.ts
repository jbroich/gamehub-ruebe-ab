import type { Expression } from "./face-brush.ts";

/**
 * Points from one joint to the next. On both sides of the body, a positive `x`
 * points away from it.
 */
export type Direction = readonly [x: number, y: number, z: number];

/** Upper arm and forearm, or thigh and shin. */
export type LimbPose = readonly [upper: Direction, lower: Direction];

/** How someone stands when nothing happens. The approved look, down to a hair. */
export interface Stance {
  readonly leftArm: LimbPose;
  readonly rightArm: LimbPose;
  readonly leftLeg: LimbPose;
  readonly rightLeg: LimbPose;
}

/**
 * Hips, chest and whatever sways on top, compared to the stance. All angles are
 * positive if something turns forward, towards the right side in the eyes of the
 * player, or leans to that side.
 */
export interface TrunkPose {
  /** Moves the hips. */
  sideways: number;
  up: number;
  forward: number;
  pitch: number;
  turn: number;
  roll: number;
  /** Comes on top of what the hips do. */
  chestPitch: number;
  chestTurn: number;
  chestRoll: number;
  /** Makes the whole figure a tiny bit wider and lower, or the opposite. */
  breath: number;
  /** Presses the trunk together. The limbs stay as they are. */
  swell: number;
  crownPitch: number;
  crownRoll: number;
  /** How far a coat is blown back and a collar up, from 0 to 1. */
  coatTrail: number;
  /**
   * How far something swings that hangs down, compared to hanging still. With a
   * pitch of half a turn, a bag flies above the hand.
   */
  pendulumPitch: number;
  pendulumRoll: number;
  /** At 1, the feet turn along with the hips, as in the air. At 0, they stay. */
  looseFeet: number;
}

/** Relative to the chest. The directions do not need a length of 1. */
export interface ArmPose {
  upperX: number;
  upperY: number;
  upperZ: number;
  lowerX: number;
  lowerY: number;
  lowerZ: number;
  /** Bends the hand towards its palm. */
  wristBend: number;
  /** Turns the hand around the forearm. */
  wristTurn: number;
}

/**
 * Where a foot is, not how the leg gets it there. That way a foot on the ground
 * stays where it is while the hips move.
 */
export interface LegPose {
  outward: number;
  /** Between the ground and the lowest point of the sole. */
  height: number;
  /** Where the ankle would be if the foot was flat on the ground. */
  forward: number;
  /** Positive if the foot stands on its toes, negative on its heel. */
  pitch: number;
  toesOut: number;
  /** How far the knee points to the outside. */
  kneeOut: number;
}

/** Everything a figure can change about itself. Lengths are as in the design. */
export interface Pose {
  readonly trunk: TrunkPose;
  readonly leftArm: ArmPose;
  readonly rightArm: ArmPose;
  readonly leftLeg: LegPose;
  readonly rightLeg: LegPose;
  hasOpenHands: boolean;
  expression: Expression;
  /**
   * How far something has flown that burst off the head. At 0 and at 1, there is
   * nothing to see.
   */
  burst: number;
}

export function createTrunkPose(): TrunkPose {
  return {
    sideways: 0,
    up: 0,
    forward: 0,
    pitch: 0,
    turn: 0,
    roll: 0,
    chestPitch: 0,
    chestTurn: 0,
    chestRoll: 0,
    breath: 0,
    swell: 0,
    crownPitch: 0,
    crownRoll: 0,
    coatTrail: 0,
    pendulumPitch: 0,
    pendulumRoll: 0,
    looseFeet: 0,
  };
}

export function createArmPose([upper, lower]: LimbPose): ArmPose {
  return {
    upperX: upper[0],
    upperY: upper[1],
    upperZ: upper[2],
    lowerX: lower[0],
    lowerY: lower[1],
    lowerZ: lower[2],
    wristBend: 0,
    wristTurn: 0,
  };
}

/** With arms hanging down, or without anything if all numbers are changes. */
export function createPose(armLength = 1): Pose {
  const down: LimbPose = [
    [0, -armLength, 0],
    [0, -armLength, 0],
  ];
  const leg = {
    outward: 0,
    height: 0,
    forward: 0,
    pitch: 0,
    toesOut: 0,
    kneeOut: 0,
  };
  return {
    trunk: createTrunkPose(),
    leftArm: createArmPose(down),
    rightArm: createArmPose(down),
    leftLeg: { ...leg },
    rightLeg: { ...leg },
    hasOpenHands: false,
    expression: "CALM",
    burst: 0,
  };
}

type Numbers<Part> = { [Key in keyof Part]: number };

const partNames = [
  "trunk",
  "leftArm",
  "rightArm",
  "leftLeg",
  "rightLeg",
] as const;

// Looking up the names once keeps every frame free of new objects.
const sample = createPose();
const trunkKeys = Object.keys(sample.trunk) as (keyof TrunkPose)[];
const armKeys = Object.keys(sample.leftArm) as (keyof ArmPose)[];
const legKeys = Object.keys(sample.leftLeg) as (keyof LegPose)[];

function mixNumbers<Part extends Numbers<Part>>(
  target: Part,
  from: Part,
  to: Part,
  share: number,
  keys: readonly (keyof Part)[],
): void {
  for (const key of keys) {
    const start = from[key];
    (target as Numbers<Part>)[key] = start + (to[key] - start) * share;
  }
}

export function mixArm(
  target: ArmPose,
  from: ArmPose,
  to: ArmPose,
  share: number,
): void {
  mixNumbers(target, from, to, share, armKeys);
}

export function mixLeg(
  target: LegPose,
  from: LegPose,
  to: LegPose,
  share: number,
): void {
  mixNumbers(target, from, to, share, legKeys);
}

/** Writes into `target`, which may be one of the other two. */
export function mixPose(target: Pose, from: Pose, to: Pose, share: number) {
  mixNumbers(target.trunk, from.trunk, to.trunk, share, trunkKeys);
  mixArm(target.leftArm, from.leftArm, to.leftArm, share);
  mixArm(target.rightArm, from.rightArm, to.rightArm, share);
  mixLeg(target.leftLeg, from.leftLeg, to.leftLeg, share);
  mixLeg(target.rightLeg, from.rightLeg, to.rightLeg, share);
  // Hands and faces cannot be halfway, so they change at once. And nothing that
  // burst ever flies back.
  const { hasOpenHands, expression, burst } = share > 0 ? to : from;
  target.hasOpenHands = hasOpenHands;
  target.expression = expression;
  target.burst = burst;
}

export function copyPose(target: Pose, source: Pose): void {
  mixPose(target, source, source, 1);
}

function areNumbersEqual<Part extends Numbers<Part>>(
  first: Part,
  second: Part,
  keys: readonly (keyof Part)[],
): boolean {
  for (const key of keys) {
    if (first[key] !== second[key]) return false;
  }
  return true;
}

export function arePosesEqual(first: Pose, second: Pose): boolean {
  return (
    first.hasOpenHands === second.hasOpenHands &&
    first.expression === second.expression &&
    first.burst === second.burst &&
    areNumbersEqual(first.trunk, second.trunk, trunkKeys) &&
    areNumbersEqual(first.leftArm, second.leftArm, armKeys) &&
    areNumbersEqual(first.rightArm, second.rightArm, armKeys) &&
    areNumbersEqual(first.leftLeg, second.leftLeg, legKeys) &&
    areNumbersEqual(first.rightLeg, second.rightLeg, legKeys)
  );
}

function addNumbers<Part extends Numbers<Part>>(
  target: Part,
  source: Part,
  factor: number,
  keys: readonly (keyof Part)[],
): void {
  for (const key of keys) {
    (target as Numbers<Part>)[key] = target[key] + source[key] * factor;
  }
}

/** Adds the numbers of another pose, multiplied by a factor. */
export function addPose(target: Pose, source: Pose, factor: number): void {
  addNumbers(target.trunk, source.trunk, factor, trunkKeys);
  addNumbers(target.leftArm, source.leftArm, factor, armKeys);
  addNumbers(target.rightArm, source.rightArm, factor, armKeys);
  addNumbers(target.leftLeg, source.leftLeg, factor, legKeys);
  addNumbers(target.rightLeg, source.rightLeg, factor, legKeys);
}

/**
 * Calculates each number of a new pose from the same number in several others.
 * Meant for preparations, not for every frame.
 */
export function combinePoses(
  poses: readonly Pose[],
  combine: (values: readonly number[]) => number,
): Pose {
  const result = createPose();
  for (const name of partNames) {
    const target: Record<string, number> = { ...result[name] };
    for (const key of Object.keys(target)) {
      const values = poses.map((pose) => {
        const part: Record<string, number> = { ...pose[name] };
        return part[key] ?? 0;
      });
      target[key] = combine(values);
    }
    Object.assign(result[name], target);
  }
  return result;
}
