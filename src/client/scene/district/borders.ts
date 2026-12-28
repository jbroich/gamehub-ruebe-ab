import type { Object3D } from "three";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addGroup, addPart, addThing } from "../ink/parts.ts";
import {
  createBlock,
  createCone,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { harborLevel } from "./ground.ts";

/**
 * What lies between two areas. Nothing stands where a way crosses it, and
 * nothing is higher than a knee where pads are behind it.
 */
export function buildBorders(district: Object3D): void {
  buildKerbs(district);
  buildGutter(district);
  buildFences(district);
  buildHarborEdge(district);
}

/** Runs along a line from its start, whatever direction that has. */
function addRow(
  parent: Object3D,
  [fromX, fromZ]: FlatPoint,
  [toX, toZ]: FlatPoint,
) {
  const row = addGroup(parent, [fromX, 0, fromZ]);
  row.rotation.y = Math.atan2(fromZ - toZ, toX - fromX);
  return { row, length: Math.hypot(toX - fromX, toZ - fromZ) };
}

function buildKerbs(district: Object3D): void {
  const kerbs = addThing(district);
  const random = createRandom(61);
  const tones = ["#8b9c98", "#7d8f8d", "#96a49d"] as const;
  const lines: (readonly [FlatPoint, FlatPoint])[] = [
    [
      [-11.62, -7.3],
      [-11.62, 3.7],
    ],
    [
      [11.7, -7.3],
      [11.7, 4.4],
    ],
    [
      [11.7, 4.5],
      [10.34, 5.08],
    ],
    // The whole front, along the ballast of the railway
    [
      [-28.2, 23.1],
      [28.8, 23.1],
    ],
    [
      [-27.2, 6.9],
      [-27.2, 5.2],
    ],
  ];
  for (const [from, to] of lines) {
    const { row, length } = addRow(kerbs, from, to);
    const count = Math.max(1, Math.round(length / 1.05));
    const size = length / count;
    for (let stone = 0; stone < count; stone++) {
      const shape = createBlock(size - 0.05, 0.32, 0.26);
      const part = addPart(row, shape, cel(random.pick(tones)), [
        (stone + 0.5) * size,
        random.between(-0.04, 0.02),
        0,
      ]);
      part.rotation.set(random.between(-0.05, 0.05), 0, 0);
    }
  }
}

/** Takes what melts at the cold store. Figures walk across its grate. */
function buildGutter(district: Object3D): void {
  const gutter = addThing(district);
  const x = -11.98;
  addDecal(gutter, createBlock(0.4, 0.01, 14.3), cel("#16242c"), [x, 0.004, 0]);
  for (let bar = 0; bar < 40; bar++) {
    const z = -7 + bar * 0.35;
    const shape = createBlock(0.4, 0.012, 0.13);
    addDecal(gutter, shape, cel("#6d7f84"), [x, 0.008, z]);
  }
}

function buildFences(district: Object3D): void {
  const wood = addThing(district);
  // Between the greenhouse and the food alley, and around both
  addPickets(wood, [-10.45, 12.7], [-10.45, 16.5], 0.55);
  addPickets(wood, [-10.45, 19.2], [-10.45, 22.9], 0.5);
  addPickets(wood, [-28.2, 12.8], [-28.2, 22.9], 0.85);
  const tin = addThing(district);
  addSheets(tin, [10.65, 15.3], [10.65, 16.6], 0.5);
  addSheets(tin, [10.65, 19.2], [10.65, 22.9], 0.45);
  addSheets(tin, [28.8, 12.8], [28.8, 22.9], 1.15);
  const wall = addThing(district);
  const { row, length } = addRow(wall, [-27.2, -7.2], [-27.2, 5]);
  const count = 8;
  for (let block = 0; block < count; block++) {
    const size = length / count;
    const height = 0.72 + (block % 3) * 0.05;
    const color = block % 2 ? "#5d7680" : "#6a838b";
    const at = (block + 0.5) * size;
    const shape = createBlock(size - 0.04, height, 0.34);
    addPart(row, shape, cel(color), [at, height / 2, 0]);
    const snow = createBlock(size * 0.86, 0.12, 0.42);
    addPart(row, snow, cel("#cfe0e2"), [at, height + 0.04, 0]);
  }
}

/** Boards that nobody ever put back straight */
function addPickets(
  parent: Object3D,
  from: FlatPoint,
  to: FlatPoint,
  height: number,
): void {
  const { row, length } = addRow(parent, from, to);
  const random = createRandom(Math.round(height * 100 + length * 10));
  const tones = [palette.darkPlank, "#8f6032", "#7a5230"] as const;
  const count = Math.round(length / 0.34);
  for (let board = 0; board < count; board++) {
    if (random.between(0, 1) < 0.08) continue;
    const tall = height * random.between(0.85, 1.12);
    const x = (board + 0.5) * (length / count);
    const picket = addGroup(row, [x, 0, 0]);
    picket.rotation.z = random.between(-0.09, 0.09);
    const paint = cel(random.pick(tones));
    addPart(picket, createBlock(0.24, tall, 0.07), paint, [0, tall / 2, 0]);
    const tip = addPart(picket, createCone(0.17, 0.14, 4), paint, [
      0,
      tall + 0.06,
      0,
    ]);
    tip.rotation.y = Math.PI / 4;
    tip.scale.z = 0.3;
  }
  const rail = createBlock(length, 0.09, 0.05);
  addPart(row, rail, cel(palette.oldWood), [length / 2, height * 0.55, -0.07]);
}

/** Sheets of tin in the colors of whatever they were before */
function addSheets(
  parent: Object3D,
  from: FlatPoint,
  to: FlatPoint,
  height: number,
): void {
  const { row, length } = addRow(parent, from, to);
  const random = createRandom(Math.round(height * 100 + length * 10));
  const tones = ["#6b4a38", "#4f5f64", "#7a5a34", "#56493f"] as const;
  const count = Math.max(1, Math.round(length / 1.25));
  const size = length / count;
  for (let sheet = 0; sheet < count; sheet++) {
    const tall = height * random.between(0.85, 1.1);
    const x = (sheet + 0.5) * size;
    const panel = addGroup(row, [x, 0, (sheet % 2) * 0.06]);
    panel.rotation.set(
      random.between(-0.06, 0.06),
      0,
      random.between(-0.04, 0.04),
    );
    const paint = cel(random.pick(tones));
    const shape = createBlock(size + 0.06, tall, 0.05);
    addPart(panel, shape, paint, [0, tall / 2, 0]);
    for (let fold = 0; fold < 4; fold++) {
      const ridge = createBlock(0.07, tall * 0.98, 0.1);
      const across = (fold / 3 - 0.5) * size * 0.8;
      addPart(panel, ridge, paint, [across, tall / 2, 0]);
    }
  }
}

/** The quay on two sides of the port, with tires that keep ships away */
function buildHarborEdge(district: Object3D): void {
  const quay = addThing(district);
  const depth = 0.55 - harborLevel;
  for (const [from, to] of [
    [
      [11.7, -7.4],
      [30.3, -7.4],
    ],
    [
      [30.3, -7.4],
      [30.3, 7.2],
    ],
  ] as const) {
    const { row, length } = addRow(quay, from, to);
    const count = Math.round(length / 3);
    const size = length / count;
    for (let block = 0; block < count; block++) {
      const x = (block + 0.5) * size;
      const color = block % 2 ? "#7d9690" : "#73897f";
      const wall = createBlock(size - 0.04, depth, 0.3);
      addPart(row, wall, cel(color), [x, 0.12 - depth / 2, 0]);
      const edge = createBlock(size - 0.04, 0.16, 0.5);
      addPart(row, edge, cel(palette.concrete), [x, 0.14, 0]);
    }
  }
}
