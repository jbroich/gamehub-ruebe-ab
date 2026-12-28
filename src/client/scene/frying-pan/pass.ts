import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import {
  createBox,
  createCutout,
  createCylinder,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { stoveY } from "./kitchen.ts";

/** Behind the pan, high enough to see everybody who has been served. */
const passY = 0.55;
/** Where the feet of whoever is on a plate are. */
export const plateY = passY + 0.14;

const passDepth = 1.9;
const findPassZ = (radius: number) => -radius - 1.75;

/** Everybody has a plate of their own, whether they need it or not. */
export function findPlate(position: number, count: number, radius: number) {
  const reach = radius + 0.4;
  const x = ((position + 0.5) / count - 0.5) * 2 * reach;
  return { x, z: findPassZ(radius) };
}

/** Where the dishes wait for the waiter. */
export function buildPass(plan: Object3D, radius: number, count: number): void {
  const pass = addThing(plan, [0, 0, findPassZ(radius)]);
  const wide = 2 * radius + 2.2;
  const top = createBox(wide, 0.16, passDepth, 0.05);
  addPart(pass, top, cel(palette.steel), [0, passY - 0.08, 0]);
  const high = passY - 0.16 - stoveY;
  const front = createBox(wide - 0.3, high, 0.2, 0.04);
  addPart(pass, front, cel(palette.slate), [0, stoveY + high / 2, 0.6]);
  for (let position = 0; position < count; position++) {
    const { x, z } = findPlate(position, count, radius);
    const plate = addThing(plan, [x, passY, z]);
    const dish = createCylinder(0.78, 0.55, 0.12, 30);
    addPart(plate, dish, cel(palette.bone), [0, 0.06, 0]);
    // A leaf of lettuce makes a dish of everything.
    const leaf = createCutout(leafShape);
    for (const [turn, color] of [
      [0.5, "#6fbf3a"],
      [2.6, "#4f9a34"],
    ] as const) {
      const paint = flat(color, { isPulledForward: true });
      const part = layDown(addDecal(plate, leaf, paint, [0, 0.13, 0]));
      part.rotation.z = turn;
    }
  }
}

const leafShape: FlatPoint[] = [
  [0.1, 0],
  [0.32, 0.26],
  [0.46, 0.2],
  [0.58, 0.3],
  [0.7, 0.14],
  [0.76, 0],
  [0.66, -0.16],
  [0.54, -0.24],
  [0.42, -0.18],
  [0.28, -0.22],
];
