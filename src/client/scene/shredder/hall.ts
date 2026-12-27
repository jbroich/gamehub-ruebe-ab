import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { addCrate } from "../district/props.ts";
import { barrelColors } from "./load.ts";
import { floorY, usualHalfWidth, wallZ } from "./measures.ts";

/** The warehouse around the belt. Nothing in here moves. */
export function buildHall(hall: Object3D, halfWidth: number): void {
  // A wider belt pushes everything next to it aside.
  const aside = halfWidth - usualHalfWidth;
  const wall = createPanel(60, 24);
  addPart(hall, wall, cel("#2c5a6c"), [0, 9, wallZ]);
  const floor = createPanel(60, 40);
  layDown(addPart(hall, floor, cel("#27485a"), [0, floorY, 8]));
  for (const height of [3.05, 7]) {
    const beam = createBox(60, 0.3, 0.4, 0.03);
    addPart(hall, beam, cel("#1f4152"), [0, height, wallZ + 0.3]);
  }
  for (let column = 0; column < 11; column++) {
    addWindow(hall, (column - 5) * 2.9, 4.9, column);
  }
  addLamp(hall, [-6.6 - aside, 6.2, -5.4]);
  addLamp(hall, [6.8 + aside, 6.2, -4.8]);
  addStores(hall, aside);
}

/** Behind it, the sun goes down, as everywhere in the district. */
function addWindow(hall: Object3D, x: number, y: number, column: number): void {
  const frame = createPanel(2, 1.9);
  addDecal(hall, frame, flat(palette.ink), [x, y, wallZ + 0.02]);
  for (const [side, row] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const isBright = (column * 3 + side * 2 + row * 5) % 4 === 0;
    const pane = createPanel(0.84, 0.78);
    addDecal(hall, pane, flat(isBright ? "#f7c62c" : palette.sunset), [
      x + side * 0.48,
      y + row * 0.44,
      wallZ + 0.04,
    ]);
  }
}

/** Hangs from the ceiling, with a cone of light down to the floor. */
function addLamp(hall: Object3D, [x, y, z]: Position): void {
  const lamp = addThing(hall, [x, y, z]);
  const iron = cel("#2a1c26");
  addPart(lamp, createCylinder(0.02, 0.02, 5, 6), iron, [0, 2.7, 0]);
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
}

/** What is still waiting for its turn on the belt. */
function addStores(hall: Object3D, aside: number): void {
  for (const [x, height, z, size, turn] of [
    [-6.1, 0, -6.6, 1.25, 0.2],
    [-7.6, 0, -7.1, 1.25, -0.1],
    [-6.9, 1.25, -6.9, 1.05, 0.5],
    [6.5, 0, -7.4, 1.25, -0.25],
    [-5.6, 0, 0.4, 1.15, 0.35],
    [6.3, 0, 3.4, 1.2, 0.2],
    [7.7, 0, 2.9, 1.2, -0.15],
    [6.9, 1.2, 3.1, 1, 0.4],
  ] as const) {
    const place = [x + Math.sign(x) * aside, floorY + height, z] as const;
    addCrate(hall, place, size, turn);
  }
  for (const [x, z] of [
    [6.2, -2.6],
    [7.2, -3.1],
    [6.9, -1.9],
    [-7.1, -0.4],
    [-6.2, 4.6],
  ] as const) {
    addStandingBarrel(hall, x + Math.sign(x) * aside, z);
  }
}

function addStandingBarrel(hall: Object3D, x: number, z: number): void {
  const barrel = addThing(hall, [x, floorY + 0.62, z]);
  const paint = cel(barrelColors.body);
  addPart(barrel, createCylinder(0.44, 0.44, 1.2, 28), paint);
  for (const height of [-0.55, 0, 0.55]) {
    const hoop = createCylinder(0.48, 0.48, 0.09, 28);
    addPart(barrel, hoop, cel(barrelColors.hoop), [0, height, 0]);
  }
}
