import { type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod, addThing, layDown } from "../ink/parts.ts";
import { addHangingLamp } from "../minigame/hall-props.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import {
  bladeTopY,
  bladeZ,
  tableDepth,
  tableHalfWidth,
  tableY,
  wallZ,
} from "./measures.ts";

const tile = 0.46;

/** The snack bar behind the market. The health office has never found it. */
export function buildKitchen(kitchen: Object3D): void {
  addWall(kitchen);
  addShelf(kitchen);
  addStove(kitchen);
  addWindow(kitchen);
  addTable(kitchen);
  addGuillotine(kitchen);
  addHangingLamp(kitchen, [0, 2.95, -0.75], 0).castShadow = false;
}

function addWall(kitchen: Object3D): void {
  const wall = createPanel(16, 8);
  addPart(kitchen, wall, cel("#3a736d"), [0, 3, wallZ]);
  const grout = flat("#2a5753");
  for (let row = 0; row < 11; row++) {
    const line = createPanel(16, 0.022);
    addDecal(kitchen, line, grout, [0, row * tile, wallZ + 0.01]);
  }
  for (let column = -14; column <= 14; column++) {
    const line = createPanel(0.022, 11 * tile);
    const place = [column * tile, 5 * tile, wallZ + 0.01] as const;
    addDecal(kitchen, line, grout, place);
  }
  // Some tiles have seen better days, and some have seen the ketchup.
  const random = createRandom(8);
  for (let stain = 0; stain < 12; stain++) {
    const [column, row] = [
      Math.round(random.between(-9, 8)),
      Math.round(random.between(1, 8)),
    ];
    const color = random.pick(["#4a8a83", "#2f625d", "#4a8a83", "#7a3a2c"]);
    const shape = createPanel(tile * 0.93, tile * 0.93);
    const place = [
      (column + 0.5) * tile,
      (row + 0.5) * tile,
      wallZ + 0.006,
    ] as const;
    addDecal(kitchen, shape, flat(color), place);
  }
  const floor = createPanel(16, 9);
  layDown(addPart(kitchen, floor, cel("#4b3a44"), [0, 0, wallZ + 4.5]));
}

function addShelf(kitchen: Object3D): void {
  const shelf = addThing(kitchen, [-2.05, 1.72, wallZ + 0.24]);
  addPart(shelf, createBox(1.9, 0.09, 0.46, 0.02), cel(palette.darkPlank));
  for (const [x, height, radius, color] of [
    [-0.72, 0.42, 0.15, "#b9402a"],
    [-0.36, 0.34, 0.13, "#d9a512"],
    [-0.03, 0.46, 0.14, "#5d7d2f"],
    [0.34, 0.3, 0.15, "#c9b48a"],
    [0.68, 0.4, 0.13, "#7a4a6e"],
  ] as const) {
    const jar = createCylinder(radius, radius, height, 18);
    addPart(shelf, jar, cel(color), [x, 0.045 + height / 2, 0]);
    const lid = createCylinder(radius * 0.8, radius * 0.8, 0.07, 18);
    addPart(shelf, lid, cel(palette.iron), [x, 0.08 + height, 0]);
  }
  // Below it, everything hangs that has a handle.
  for (const [x, radius] of [
    [-0.62, 0.21],
    [-0.12, 0.17],
    [0.34, 0.23],
  ] as const) {
    const pan = addThing(kitchen, [-2.05 + x, 1.12, wallZ + 0.16]);
    const plate = createCylinder(radius, radius * 0.86, 0.07, 22);
    addPart(pan, plate, cel("#2d2733")).rotation.x = Math.PI / 2;
    addPart(pan, createBlock(0.055, 0.34, 0.03), cel(palette.iron), [
      0,
      radius + 0.14,
      0,
    ]);
  }
}

function addStove(kitchen: Object3D): void {
  const stove = addThing(kitchen, [2.35, 0, wallZ + 0.55]);
  addPart(
    stove,
    createBox(1.7, 0.92, 0.9, 0.03),
    cel(palette.slate),
    [0, 0.46, 0],
  );
  addPart(
    stove,
    createBox(1.1, 0.5, 0.05, 0.02),
    cel(palette.iron),
    [0, 0.42, 0.46],
  );
  addDecal(stove, createPanel(0.86, 0.28), flat(palette.fire), [0, 0.42, 0.49]);
  for (const x of [-0.55, -0.2, 0.2, 0.55]) {
    const knob = createCylinder(0.05, 0.05, 0.05, 12);
    addPart(stove, knob, cel(palette.bone), [x, 0.8, 0.46]).rotation.x =
      Math.PI / 2;
  }
  const pot = addThing(kitchen, [2.05, 0.92, wallZ + 0.55]);
  addPart(
    pot,
    createCylinder(0.36, 0.33, 0.5, 26),
    cel(palette.steel),
    [0, 0.25, 0],
  );
  addPart(
    pot,
    createCylinder(0.39, 0.39, 0.06, 26),
    cel("#c3d2d6"),
    [0, 0.53, 0],
  );
  addPart(pot, createBall(0.06, 12, 8), cel(palette.ink), [0, 0.6, 0]);
  for (const side of [-1, 1]) {
    addPart(pot, createRing(0.08, 0.025, 6, 14), cel(palette.iron), [
      side * 0.4,
      0.36,
      0,
    ]);
  }
}

/** The sun does what it always does here. */
function addWindow(kitchen: Object3D): void {
  const window = addThing(kitchen, [1.75, 2.2, wallZ + 0.03]);
  addPart(window, createBox(1.5, 1.15, 0.08, 0.02), cel("#2a1c26"));
  for (const [color, y, height] of [
    ["#ef8a24", -0.28, 0.46],
    ["#d1531f", 0.08, 0.28],
    ["#96301f", 0.36, 0.3],
  ] as const) {
    addDecal(window, createPanel(1.34, height), flat(color), [0, y, 0.045]);
  }
  addDecal(window, createPanel(0.05, 1), flat("#2a1c26"), [0, 0, 0.05]);
}

function addTable(kitchen: Object3D): void {
  const table = addThing(kitchen);
  const width = 2 * tableHalfWidth;
  for (let board = 0; board < 5; board++) {
    const depth = tableDepth / 5;
    const color = board % 2 ? palette.plank : palette.palePlank;
    const shape = createBox(width, 0.1, depth * 0.95, 0.015);
    addPart(table, shape, cel(color), [
      0,
      tableY - 0.05,
      (board - 2) * depth + 0.1,
    ]);
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const leg = createBox(0.11, tableY - 0.1, 0.11, 0.015);
      addPart(table, leg, cel(palette.darkPlank), [
        x * (tableHalfWidth - 0.09),
        (tableY - 0.1) / 2,
        z * (tableDepth / 2 - 0.12) + 0.1,
      ]);
    }
  }
}

/** France would be proud. The onion is not. */
function addGuillotine(kitchen: Object3D): void {
  const frame = addThing(kitchen, [0, tableY, bladeZ]);
  const height = bladeTopY - tableY + 0.42;
  const wood = cel("#7a2f26");
  for (const x of [-0.4, 0.4]) {
    const post = createBox(0.1, height, 0.13, 0.015);
    addPart(frame, post, wood, [x, height / 2, 0]);
  }
  addPart(frame, createBox(1.06, 0.13, 0.17, 0.02), wood, [0, height, 0]);
  const gable = createCutout([
    [-0.42, 0],
    [0.42, 0],
    [0, 0.2],
  ]);
  addPart(frame, gable, wood, [0, height + 0.06, 0]);
  const from = new Vector3(-0.32, height - 0.03, 0.05);
  const to = new Vector3(0.32, height - 0.03, 0.05);
  addRod(frame, from, to, 0.03, cel(palette.steel));
}
