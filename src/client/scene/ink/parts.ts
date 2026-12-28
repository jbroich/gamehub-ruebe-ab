import { type BufferGeometry, Group, Object3D, Vector3 } from "three";
import { createCylinder } from "../shapes/geometries.ts";
import type { Paint } from "./paint.ts";

export type Position = readonly [x: number, y: number, z: number];

const origin: Position = [0, 0, 0];

/** A piece of the scene as it is built. Only its baked copy is ever rendered. */
export class Part extends Object3D {
  readonly geometry: BufferGeometry;
  readonly paint: Paint;
  /** Decals lie on a surface and get neither an outline nor a shadow. */
  readonly isDecal: boolean;
  /** How strong the strokes in its half light are, from 0 for none to 1. */
  strokes = 1;

  constructor(geometry: BufferGeometry, paint: Paint, isDecal: boolean) {
    super();
    this.geometry = geometry;
    this.paint = paint;
    this.isDecal = isDecal;
    this.castShadow = !isDecal;
  }
}

/**
 * One thing in the eyes of the player. It gets one thick outline all around,
 * its parts only get thin lines between them. A part outside of any thing
 * stands for itself.
 */
export class Thing extends Group {}

export function addGroup(parent: Object3D, position = origin): Group {
  const group = new Group();
  group.position.set(...position);
  parent.add(group);
  return group;
}

/** `turn` is the angle around the vertical axis. */
export function addThing(parent: Object3D, position = origin, turn = 0): Thing {
  const thing = new Thing();
  thing.position.set(...position);
  thing.rotation.y = turn;
  parent.add(thing);
  return thing;
}

function add(
  parent: Object3D,
  geometry: BufferGeometry,
  paint: Paint,
  position: Position,
  isDecal: boolean,
): Part {
  const part = new Part(geometry, paint, isDecal);
  part.position.set(...position);
  parent.add(part);
  return part;
}

export function addPart(
  parent: Object3D,
  geometry: BufferGeometry,
  paint: Paint,
  position = origin,
): Part {
  return add(parent, geometry, paint, position, false);
}

export function addDecal(
  parent: Object3D,
  geometry: BufferGeometry,
  paint: Paint,
  position = origin,
): Part {
  return add(parent, geometry, paint, position, true);
}

/** Puts something that was built upright flat on the ground, facing up. */
export function layDown(part: Part): Part {
  part.rotation.x = -Math.PI / 2;
  return part;
}

export function toVector(position: Position): Vector3 {
  return new Vector3(...position);
}

const up = new Vector3(0, 1, 0);

function placeBetween(part: Part, from: Vector3, to: Vector3): Part {
  const way = to.clone().sub(from);
  part.position.copy(from).addScaledVector(way, 0.5);
  part.quaternion.setFromUnitVectors(up, way.normalize());
  return part;
}

export type RodRadius = number | readonly [from: number, to: number];

function createRod(from: Vector3, to: Vector3, radius: RodRadius) {
  const [first, last] =
    typeof radius === "number" ? [radius, radius] : [radius[0], radius[1]];
  return createCylinder(last, first, from.distanceTo(to), 28);
}

/** A straight piece from one point to another, which may become thinner. */
export function addRod(
  parent: Object3D,
  from: Vector3,
  to: Vector3,
  radius: RodRadius,
  paint: Paint,
): Part {
  const rod = addPart(parent, createRod(from, to, radius), paint);
  return placeBetween(rod, from, to);
}

export function addRodDecal(
  parent: Object3D,
  from: Vector3,
  to: Vector3,
  radius: RodRadius,
  paint: Paint,
): Part {
  const rod = addDecal(parent, createRod(from, to, radius), paint);
  return placeBetween(rod, from, to);
}
