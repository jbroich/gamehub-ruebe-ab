import { type Object3D, type Quaternion, Vector3 } from "three";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addGroup, addPart, addRod } from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCapsule,
  createCylinder,
} from "../shapes/geometries.ts";
import type { Direction } from "./pose.ts";

/** -1 for the left side in the eyes of the player, 1 for the right one. */
export type Side = -1 | 1;

/** Poses are written for the right side, the left one is mirrored. */
export function directionOn(side: Side, [x, y, z]: Direction): Vector3 {
  const direction = new Vector3(x, y, z).normalize();
  direction.x *= side;
  return direction;
}

/** Hands are built hanging down. */
export const down = new Vector3(0, -1, 0);

export interface FistLook {
  readonly size: number;
  readonly color: string;
  /** The color of a bandage around the hand and wrist. */
  readonly bandage?: string;
  /** Whoever holds on to something never opens the hands, whatever happens. */
  readonly isAlwaysClosed?: boolean;
}

/** Adds a node in which a hand hangs down, with its palm to the front. */
export function addHand(
  figure: Object3D,
  { end }: Limb,
  turn: Quaternion,
  size: number,
): Object3D {
  const hand = addGroup(figure, end.toArray());
  hand.quaternion.copy(turn);
  hand.scale.setScalar(size);
  return hand;
}

export function addPalm(hand: Object3D, { color, bandage }: FistLook): void {
  const palm = createBox(0.25, 0.22, 0.2, 0.06);
  addPart(hand, palm, cel(bandage ?? color), [0, -0.08, 0]);
  if (!bandage) return;
  for (let layer = 0; layer < 3; layer++) {
    const strip = createCylinder(0.105, 0.1, 0.055, 20);
    const part = addPart(hand, strip, cel(bandage), [
      0,
      0.07 + layer * 0.065,
      0,
    ]);
    part.rotation.z = ((layer % 2) - 0.5) * 0.18;
  }
}

/** A hand has both kinds of fingers and shows one of them, see `Rig`. */
export function addFingers(
  hand: Object3D,
  { color }: FistLook,
  isOpen: boolean,
): void {
  const skin = cel(color);
  for (let finger = 0; finger < 4; finger++) {
    if (isOpen) {
      const part = addPart(hand, createCapsule(0.034, 0.17, 10), skin, [
        -0.1 + finger * 0.066,
        -0.27,
        0.02,
      ]);
      part.rotation.z = (finger - 1.5) * 0.22;
    } else {
      addPart(hand, createBox(0.062, 0.13, 0.15, 0.028), skin, [
        -0.096 + finger * 0.064,
        -0.2,
        0.05,
      ]);
    }
  }
  const thumb = addPart(
    hand,
    createCapsule(0.04, 0.1),
    skin,
    [0.13, -0.12, 0.08],
  );
  thumb.rotation.z = isOpen ? 0.9 : 0.35;
}

export interface BootLook {
  readonly size: number;
  readonly color: string;
  readonly sole: string;
}

/** How far the sole is below the ankle, for a boot of size 1. */
export const bootHeight = 0.24;
/** Where the sole ends in front of the ankle and behind it. */
export const bootFront = 0.345;
export const bootBack = 0.15;

export function addBoot(
  figure: Object3D,
  { end }: Limb,
  turn: Quaternion,
  { size, color, sole }: BootLook,
): void {
  const boot = addGroup(figure, end.toArray());
  boot.quaternion.copy(turn);
  boot.scale.setScalar(size);
  const leather = cel(color);
  const rubber = cel(sole);
  addPart(boot, createCylinder(0.13, 0.115, 0.26, 24), leather, [0, 0.05, 0]);
  addPart(boot, createBox(0.25, 0.17, 0.44, 0.07), leather, [0, -0.1, 0.1]);
  addPart(boot, createBox(0.29, 0.07, 0.5, 0.02), rubber, [0, -0.2, 0.1]);
  addPart(boot, createBox(0.29, 0.05, 0.13, 0.015), rubber, [0, -0.215, -0.09]);
  for (let lace = 0; lace < 2; lace++) {
    const shape = createBox(0.15, 0.022, 0.02, 0.008);
    addPart(boot, shape, cel(palette.bone), [0, 0.01 + lace * 0.07, 0.125]);
  }
}

/** The thickness of a limb at its three joints. */
export type LimbRadii = readonly [upper: number, middle: number, lower: number];

/** Three joints with two rigid pieces between them. */
export interface Limb {
  readonly start: Vector3;
  readonly middle: Vector3;
  readonly end: Vector3;
}

export function bendLimb(
  start: Vector3,
  directions: readonly [Vector3, Vector3],
  lengths: readonly [number, number],
): Limb {
  const middle = start.clone().addScaledVector(directions[0], lengths[0]);
  const end = middle.clone().addScaledVector(directions[1], lengths[1]);
  return { start, middle, end };
}

export function addUpperArm(
  upperArm: Object3D,
  { start, middle }: Limb,
  [shoulder, elbow]: LimbRadii,
  color: string,
): void {
  const paint = cel(color);
  addPart(
    upperArm,
    createBall(shoulder * 1.25, 24, 16),
    paint,
    start.toArray(),
  );
  addRod(upperArm, start, middle, [shoulder, elbow * 0.85], paint);
}

export function addForearm(
  forearm: Object3D,
  { middle, end }: Limb,
  [, elbow, wrist]: LimbRadii,
  color: string,
): void {
  const paint = cel(color);
  // The ball fills the gap between both parts however far the elbow bends.
  addPart(forearm, createBall(elbow * 0.92, 24, 16), paint, middle.toArray());
  addRod(forearm, middle, end, [elbow, wrist], paint);
}

export function addThigh(
  thigh: Object3D,
  { start, middle }: Limb,
  [hip, knee]: LimbRadii,
  color: string,
): void {
  addRod(thigh, start, middle, [hip, knee], cel(color));
}

export function addShin(
  shin: Object3D,
  { middle, end }: Limb,
  [, knee, ankle]: LimbRadii,
  color: string,
  kneeColor: string,
): void {
  const cap = createBall(knee * 1.08, 24, 16);
  addPart(shin, cap, cel(kneeColor), middle.toArray());
  addRod(shin, middle, end, [knee, ankle], cel(color));
}

/** A cuff or band around the forearm, measured from the wrist upwards. */
export function addBand(
  figure: Object3D,
  { middle, end }: Limb,
  [from, to]: readonly [from: number, to: number],
  radius: readonly [from: number, to: number],
  color: string,
): void {
  addRod(
    figure,
    end.clone().lerp(middle, from),
    end.clone().lerp(middle, to),
    radius,
    cel(color),
  );
}
