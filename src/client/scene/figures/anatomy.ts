import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { FigureDesign } from "./design.ts";
import {
  bendLimb,
  bootBack,
  bootFront,
  bootHeight,
  directionOn,
  down,
  type Limb,
  type Side,
} from "./limbs.ts";
import { createPose, type LegPose, type LimbPose, type Pose } from "./pose.ts";

const restingToesOut = 0.38;

/** What happens to an ankle while the foot rolls over its toes or its heel. */
export interface Tread {
  /** How much higher the ankle is than with a flat foot. */
  readonly raise: number;
  /** How far the ankle moves ahead while the sole stays where it touches. */
  readonly shift: number;
}

/** Writes into `target`, because this is needed several times per frame. */
export function treadWith(
  target: { raise: number; shift: number },
  pitch: number,
  bootSize: number,
): Tread {
  const height = bootHeight * bootSize;
  const edge = (pitch > 0 ? bootFront : -bootBack) * bootSize;
  target.raise = height * (Math.cos(pitch) - 1) + edge * Math.sin(pitch);
  target.shift = edge * (1 - Math.cos(pitch)) + height * Math.sin(pitch);
  return target;
}

/**
 * Knees bend ahead. A little upwards, so that this also says something about a
 * leg that is stretched out to the front.
 */
export const kneeAhead = new Vector3(0, 0.35, 1).normalize();
const across = new Vector3();
const angles = new Euler(0, 0, 0, "YXZ");

/** How a boot is turned, wherever the shin above it points. */
export function turnBoot(
  target: Quaternion,
  pitch: number,
  toesOut: number,
  side: Side,
): Quaternion {
  return target.setFromEuler(angles.set(pitch, toesOut * side, 0));
}

/** Finds where the knee of a leg points that goes in the direction `along`. */
export function kneeDirection(
  target: Vector3,
  along: Vector3,
  kneeOut: number,
  side: Side,
  ahead: Vector3 = kneeAhead,
): Vector3 {
  target.copy(ahead).addScaledVector(along, -ahead.dot(along)).normalize();
  across.crossVectors(target, along);
  const angle = kneeOut * side;
  return target
    .multiplyScalar(Math.cos(angle))
    .addScaledVector(across, Math.sin(angle));
}

/** One side of the body in the stance, before it is lifted onto the ground. */
export interface SideAnatomy {
  readonly side: Side;
  readonly arm: Limb;
  readonly hand: Quaternion;
  readonly leg: Limb;
  readonly boot: Quaternion;
  readonly bootTilt: number;
}

export interface Anatomy {
  readonly left: SideAnatomy;
  readonly right: SideAnatomy;
  /** Puts the lower one of both soles on the ground. */
  readonly lift: number;
  /** The stance, described like every other pose. */
  readonly stance: Pose;
}

/** Works out where all joints are while a figure stands. */
export function measureAnatomy(design: FigureDesign): Anatomy {
  const { stance } = design;
  const left = measureSide(design, stance.leftArm, stance.leftLeg, -1);
  const right = measureSide(design, stance.rightArm, stance.rightLeg, 1);
  const drop = bootHeight * design.boot.size;
  const lift = drop - Math.min(left.leg.end.y, right.leg.end.y);
  const pose = createPose();
  Object.assign(pose.leftArm, armOf(stance.leftArm));
  Object.assign(pose.rightArm, armOf(stance.rightArm));
  Object.assign(pose.leftLeg, legOf(left, design.boot.size, lift));
  Object.assign(pose.rightLeg, legOf(right, design.boot.size, lift));
  return { left, right, lift, stance: pose };
}

function measureSide(
  design: FigureDesign,
  arm: LimbPose,
  leg: LimbPose,
  side: Side,
): SideAnatomy {
  const [shoulderDistance, shoulderHeight] = design.shoulder;
  const [bendX, bendZ] = design.body.bendAt(shoulderHeight);
  const shoulder = new Vector3(
    bendX + side * shoulderDistance,
    shoulderHeight,
    bendZ,
  );
  const forearm = directionOn(side, arm[1]);
  const [hipDistance, hipHeight] = design.hip;
  const shin = directionOn(side, leg[1]);
  const bootTilt = MathUtils.clamp(-shin.z * 1.1, -1.1, 1.2);
  return {
    side,
    arm: bendLimb(
      shoulder,
      [directionOn(side, arm[0]), forearm],
      design.armLengths,
    ),
    hand: new Quaternion().setFromUnitVectors(down, forearm),
    leg: bendLimb(
      new Vector3(side * hipDistance, hipHeight, 0),
      [directionOn(side, leg[0]), shin],
      design.legLengths,
    ),
    boot: turnBoot(new Quaternion(), bootTilt, restingToesOut, side),
    bootTilt,
  };
}

function armOf([upper, lower]: LimbPose) {
  // With a length of 1, mixing two poses favors neither of them.
  const [upperArm, forearm] = [upper, lower].map((direction) =>
    directionOn(1, direction),
  ) as [Vector3, Vector3];
  return {
    upperX: upperArm.x,
    upperY: upperArm.y,
    upperZ: upperArm.z,
    lowerX: forearm.x,
    lowerY: forearm.y,
    lowerZ: forearm.z,
  };
}

/** Turns the joints of a standing leg around into what a pose says about it. */
function legOf(
  { side, leg, bootTilt }: SideAnatomy,
  bootSize: number,
  lift: number,
): LegPose {
  const { raise, shift } = treadWith(
    { raise: 0, shift: 0 },
    bootTilt,
    bootSize,
  );
  const along = leg.end.clone().sub(leg.start).normalize();
  const knee = leg.middle.clone().sub(leg.start);
  knee.addScaledVector(along, -knee.dot(along)).normalize();
  const ahead = kneeDirection(new Vector3(), along, 0, side);
  const outside = kneeDirection(new Vector3(), along, Math.PI / 2, side);
  return {
    outward: side * leg.end.x - Math.sin(restingToesOut) * shift,
    height: leg.end.y + lift - bootHeight * bootSize - raise,
    forward: leg.end.z - Math.cos(restingToesOut) * shift,
    pitch: bootTilt,
    toesOut: restingToesOut,
    kneeOut: Math.atan2(knee.dot(outside), knee.dot(ahead)),
  };
}
