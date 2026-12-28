import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Part,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createCutout,
  createCylinder,
  createDisc,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { barrelColors } from "./goods.ts";

/** What stands and hangs around in every hall of the market. */

/**
 * Hangs from the ceiling, with a cone of light down to the floor.
 * @returns the cable, whose shadow may be in the way on a wall.
 */
export function addHangingLamp(
  hall: Object3D,
  [x, y, z]: Position,
  floorY: number,
): Part {
  const lamp = addThing(hall, [x, y, z]);
  const iron = cel("#2a1c26");
  const cable = createCylinder(0.02, 0.02, 5, 6);
  const part = addPart(lamp, cable, iron, [0, 2.7, 0]);
  addPart(lamp, createCylinder(0.13, 0.6, 0.42, 24), iron);
  addDecal(lamp, createBall(0.2, 16, 10), flat(palette.lampCore), [0, -0.2, 0]);
  const height = y - floorY - 0.2;
  const cone: FlatPoint[] = [
    [-0.5, 0],
    [0.5, 0],
    [2.5, -height],
    [-2.5, -height],
  ];
  const light = flat(palette.lampLight, { opacity: 0.16 });
  addDecal(lamp, createCutout(cone), light, [0, -0.2, 0]);
  const pool = flat(palette.lampLight, { opacity: 0.3 });
  const place: Position = [x, floorY + 0.02, z];
  layDown(addDecal(hall, createDisc(2.5, 44), pool, place)).scale.y = 0.6;
  return part;
}

/** @param y How high the ground is it stands on. */
export function addStandingBarrel(hall: Object3D, [x, y, z]: Position): void {
  const barrel = addThing(hall, [x, y + 0.62, z]);
  const paint = cel(barrelColors.body);
  addPart(barrel, createCylinder(0.44, 0.44, 1.2, 28), paint);
  for (const height of [-0.55, 0, 0.55]) {
    const hoop = createCylinder(0.48, 0.48, 0.09, 28);
    addPart(barrel, hoop, cel(barrelColors.hoop), [0, height, 0]);
  }
}
