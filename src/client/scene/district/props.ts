import { Object3D, Vector3 } from "three";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Position,
  type Thing,
  toVector,
} from "../ink/parts.ts";
import {
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";

import { rankAs } from "./emphasis.ts";

/** Things that stand in more than one area. */

/** The colors of the side walls and of the frame with its ribs. */
export type ContainerColors = readonly [wall: string, frame: string];

export function addContainer(
  district: Object3D,
  position: Position,
  width: number,
  [wall, frame]: ContainerColors,
): Thing {
  const container = addThing(district, position);
  addPart(container, createBox(width, 1.5, 2.1, 0.03), cel(wall), [0, 0.75, 0]);
  const ribCount = Math.round(width / 0.3);
  for (let rib = 0; rib < ribCount; rib++) {
    addPart(container, createBox(0.13, 1.2, 0.07, 0.02), cel(frame), [
      -width / 2 + ((rib + 0.5) * width) / ribCount,
      0.75,
      1.06,
    ]);
  }
  for (const height of [0.07, 1.43]) {
    const beam = createBox(width + 0.06, 0.15, 2.18, 0.02);
    addPart(container, beam, cel(frame), [0, height, 0]);
  }
  for (const side of [-1, 1]) {
    addPart(container, createBox(0.15, 1.5, 0.15, 0.02), cel(frame), [
      side * (width / 2 - 0.04),
      0.75,
      1.03,
    ]);
  }
  return container;
}

/** Boards that lead from one point to another. */
export function addPlankway(
  district: Object3D,
  from: Position,
  to: Position,
  width: number,
  boardCount: number,
): void {
  const start = toVector(from);
  const way = toVector(to).sub(start);
  const boardLength = (way.length() / boardCount) * 0.86;
  const plankway = rankAs(addThing(district), "WAY");
  for (let board = 0; board < boardCount; board++) {
    const place = start
      .clone()
      .addScaledVector(way, (board + 0.5) / boardCount);
    const part = addPart(
      plankway,
      createBox(width, 0.08, boardLength, 0.02),
      cel(plankColorOf(board)),
      place.toArray(),
    );
    part.lookAt(place.clone().add(way));
  }
}

/** Every third board is darker, as if someone had replaced it. */
export function plankColorOf(board: number): string {
  return board % 3 ? palette.plank : palette.darkPlank;
}

export function addCrate(
  district: Object3D,
  [x, y, z]: Position,
  size: number,
  turn: number,
  color: string = palette.plank,
): void {
  const crate = addThing(district, [x, y + size / 2, z], turn);
  const inside = createBox(size * 0.94, size * 0.94, size * 0.94, 0.01);
  addPart(crate, inside, cel(palette.oldWood));
  for (const side of [-1, 1]) {
    for (const row of [-1, 0, 1]) {
      const height = row * size * 0.345;
      const front = createBox(size, size * 0.25, size * 0.05, 0.01);
      addPart(crate, front, cel(color), [0, height, side * size * 0.48]);
      const flank = createBox(size * 0.05, size * 0.25, size, 0.01);
      addPart(crate, flank, cel(color), [side * size * 0.48, height, 0]);
    }
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      addPart(
        crate,
        createBox(size * 0.13, size * 1.02, size * 0.13, 0.01),
        cel(palette.darkPlank),
        [x * size * 0.47, 0, z * size * 0.47],
      );
    }
  }
  for (let board = 0; board < 4; board++) {
    addPart(
      crate,
      createBox(size, size * 0.05, size * 0.21, 0.01),
      cel(color),
      [0, size * 0.48, (board - 1.5) * size * 0.25],
    );
  }
}

/** A streetlamp, whose arm points to the middle of the district. */
/**
 * A lamp that does not shine yet.
 * @returns on which side of the post its light is.
 */
export function addLampPost(
  district: Object3D,
  x: number,
  z: number,
): { lamp: Thing; side: number } {
  const lamp = addThing(district, [x, 0, z]);
  const side = Math.sign(-x);
  const iron = cel("#2f2a38");
  addPart(lamp, createCylinder(0.07, 0.1, 4.6, 14), iron, [0, 2.3, 0]);
  addPart(lamp, createBox(1, 0.1, 0.1, 0.03), iron, [side * 0.45, 4.55, 0]);
  addPart(lamp, createBox(0.6, 0.14, 0.3, 0.05), iron, [side * 0.95, 4.48, 0]);
  addDecal(lamp, createBox(0.45, 0.05, 0.22, 0.02), flat(palette.lampCore), [
    side * 0.95,
    4.39,
    0,
  ]);
  return { lamp, side };
}

export function addLamp(district: Object3D, x: number, z: number): void {
  const { lamp, side } = addLampPost(district, x, z);
  const cone: FlatPoint[] = [
    [-0.22, 0],
    [0.22, 0],
    [1.5, -4.35],
    [-1.5, -4.35],
  ];
  const light = flat(palette.lampLight, { opacity: 0.2 });
  addDecal(lamp, createCutout(cone), light, [side * 0.95, 4.37, 0]);
  addLightOnGround(
    district,
    [x + side * 0.95, 0.016, z],
    1.6,
    0.6,
    palette.lampLight,
    0.32,
  );
}

/** A pool of light, seen from the side and therefore flatter than a circle. */
export function addLightOnGround(
  district: Object3D,
  position: Position,
  radius: number,
  flatness: number,
  color: string,
  opacity: number,
): void {
  const pool = createDisc(radius, 40);
  const light = layDown(
    addDecal(district, pool, flat(color, { opacity }), position),
  );
  light.scale.y = flatness;
}

export interface NeonTube {
  readonly points: readonly FlatPoint[];
  readonly color: string;
  readonly isClosed?: boolean;
}

/** Bent tubes in front of a sign. */
export function addNeon(
  sign: Object3D,
  tubes: readonly NeonTube[],
  center: Position,
  shape: { radius: number; segments: number; sides: number; tension: number },
): void {
  for (const { points, color, isClosed } of tubes) {
    const path = points.map(([x, y]) =>
      new Vector3(x, y, 0).add(toVector(center)),
    );
    addDecal(sign, createTube(path, { ...shape, isClosed }), flat(color));
  }
}

/** Yellow and black stripes, for a strip of the given size. */
export function createHazardStripes(
  width: number,
  height: number,
  stripeCount: number,
): Drawing {
  const pixelWidth = 1024;
  const pixelHeight = Math.round((pixelWidth * height) / width);
  return {
    width: pixelWidth,
    height: pixelHeight,
    draw(context) {
      context.fillStyle = palette.acid;
      context.fillRect(0, 0, pixelWidth, pixelHeight);
      context.fillStyle = palette.ink;
      const distance = pixelWidth / stripeCount;
      for (let stripe = -2; stripe < stripeCount + 2; stripe++) {
        const left = stripe * distance;
        context.beginPath();
        context.moveTo(left, pixelHeight);
        context.lineTo(left + distance / 2, pixelHeight);
        context.lineTo(left + distance / 2 + pixelHeight, 0);
        context.lineTo(left + pixelHeight, 0);
        context.fill();
      }
    },
  };
}

/** A wheel that stands upright, with the axle along z. */
export function addWheel(
  vehicle: Object3D,
  position: Position,
  tire: { radius: number; width: number; sides: number },
  hub: { radius: number; width: number },
): void {
  const wheel = createCylinder(
    tire.radius,
    tire.radius,
    tire.width,
    tire.sides,
  );
  const cap = createCylinder(hub.radius, hub.radius, hub.width, 16);
  for (const part of [
    addPart(vehicle, wheel, cel(palette.rubber), position),
    addPart(vehicle, cap, cel(palette.bone), position),
  ]) {
    part.rotation.x = Math.PI / 2;
  }
}
