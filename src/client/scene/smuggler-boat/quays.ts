import type { Object3D } from "three";
import { smugglerBoat } from "../../../shared/minigames/smuggler-boat.ts";
import { addCrate, createHazardStripes } from "../district/props.ts";
import { sky } from "../district/sky.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom, type Random } from "../shapes/random.ts";
import { buildPiers } from "./lock.ts";

const { halfDepth, length } = smugglerBoat;
const backZ = -halfDepth - 0.35;
const frontZ = halfDepth + 0.35;
const quayHeight = 0.95;
const wallZ = backZ - 3.1;
const from = -54;
const to = length + 46;

/** The canal at night, from one end to the other. Nothing in here moves. */
export function buildQuays(canal: Object3D): void {
  const random = createRandom(41);
  // The same evening as everywhere in the district, at both ends of the canal.
  for (const [x, turn] of [
    [from - 1, Math.PI / 2],
    [to + 1, -Math.PI / 2],
  ] as const) {
    const evening = createPanel(150, 84);
    const horizon = flat("#ffffff", { drawing: sky });
    addDecal(canal, evening, horizon, [x, -14, 40]).rotation.y = turn;
  }
  const middle = (from + to) / 2;
  const width = to - from;
  const water = createPanel(width, 2 * halfDepth + 1.2);
  layDown(addPart(canal, water, cel("#1c4a61"), [middle, 0, 0]));
  addReflections(canal, random);
  for (const [z, color] of [
    [backZ - 4, "#3b5560"],
    [frontZ + 8, "#33505b"],
  ] as const) {
    const depth = z < 0 ? 8 : 16;
    const street = createBox(width, quayHeight, depth, 0.02);
    addPart(canal, street, cel(color), [middle, quayHeight / 2, z]);
  }
  for (let x = from; x < to; x += 2.6) {
    const color = Math.round(x * 3) % 2 ? "#5f7a78" : "#566e6e";
    const block = createBox(2.54, 0.22, 0.6, 0.03);
    addPart(canal, block, cel(color), [x + 1.3, quayHeight, backZ - 0.2]);
    addPart(canal, block, cel(color), [x + 1.3, quayHeight, frontZ + 0.2]);
    const face = createBox(2.54, quayHeight, 0.12, 0.02);
    addPart(canal, face, cel(color === "#5f7a78" ? "#466065" : "#3f585e"), [
      x + 1.3,
      quayHeight / 2,
      backZ + 0.02,
    ]);
  }
  for (let x = from + 4; x < to; x += 9.3) addBollard(canal, x);
  let number = 0;
  for (let x = from; x < to; number++) {
    const size = random.pick([7.5, 9.5, 11]);
    buildWarehouse(canal, x + size / 2, size, number, random);
    x += size;
  }
  for (let x = from + 6; x < to; x += 15.5) addQuayLamp(canal, x);
  buildStart(canal);
  buildPiers(canal);
  buildHidingPlace(canal);
}

/** Light from the windows lies on the water in stripes. */
function addReflections(canal: Object3D, { between, pick }: Random): void {
  const colors = ["#2f6d86", "#2f6d86", "#3a7f98", palette.sunset];
  for (let x = from; x < to; x += 0.62) {
    const stripe = createPanel(between(0.4, 1.8), 0.06);
    const place = [x, 0.006, between(-halfDepth, halfDepth)] as const;
    layDown(addDecal(canal, stripe, flat(pick(colors)), place));
  }
}

function addBollard(canal: Object3D, x: number): void {
  const bollard = addThing(canal, [x, quayHeight, backZ - 0.6]);
  const iron = cel(palette.iron);
  addPart(bollard, createCylinder(0.16, 0.2, 0.5, 14), iron, [0, 0.3, 0]);
  addPart(bollard, createCylinder(0.24, 0.24, 0.12, 14), iron, [0, 0.56, 0]);
}

const walls = ["#5b3440", "#6d3f36", "#4c3a52", "#63483a"] as const;

function buildWarehouse(
  canal: Object3D,
  x: number,
  width: number,
  number: number,
  { between, pick }: Random,
): void {
  const height = between(7.5, 11);
  const house = addThing(canal, [x, quayHeight, wallZ]);
  const color = walls[number % walls.length] ?? walls[0];
  const body = createBox(width - 0.1, height, 3, 0.04);
  addPart(house, body, cel(color), [0, height / 2, -1.5]);
  const gable: FlatPoint[] = [
    [-width / 2, 0],
    [width / 2, 0],
    [0, 2.1],
  ];
  addPart(house, createCutout(gable), cel(color), [0, height, -0.1]);
  const beam = createBox(0.18, 0.18, 1.5, 0.03);
  addPart(house, beam, cel(palette.darkPlank), [0, height + 0.7, 0.5]);
  const columns = Math.floor(width / 2.5);
  for (let column = 0; column < columns; column++) {
    const left = (column - (columns - 1) / 2) * 2.4;
    for (const row of [0, 1]) {
      const isGate = row === 0 && column === number % columns;
      if (isGate) addGate(house, left, number);
      else
        addWindow(house, left, 1.95 + row * 2.9, (column + number + row) % 3);
    }
  }
  if (number % 3 === 0) {
    addCrate(canal, [x - 2, quayHeight, wallZ + 0.9], 0.9, between(-0.3, 0.3));
    addCrate(canal, [x - 1, quayHeight, wallZ + 1], pick([0.7, 0.8]), 0.4);
  }
}

function addWindow(house: Object3D, x: number, y: number, light: number): void {
  addPart(house, createBox(1.36, 1.5, 0.12, 0.02), cel("#2a2030"), [
    x,
    y,
    0.02,
  ]);
  const color = ["#24384a", palette.windowLight, "#b8631f"][light] ?? "";
  for (const side of [-1, 1]) {
    for (const row of [-1, 1]) {
      const pane = createPanel(0.52, 0.58);
      const place = [x + side * 0.31, y + row * 0.35, 0.09] as const;
      addDecal(house, pane, flat(color), place);
    }
  }
}

function addGate(house: Object3D, x: number, number: number): void {
  const colors = [palette.darkTeal, palette.darkRust, "#4f5a2c"];
  const frame = createBox(2, 2.7, 0.14, 0.03);
  addPart(house, frame, cel("#2a2030"), [x, 1.35, 0.03]);
  const door = createBox(1.7, 2.45, 0.1, 0.02);
  const color = cel(colors[number % 3] ?? palette.teal);
  addPart(house, door, color, [x, 1.22, 0.1]);
  for (const angle of [-1, 1]) {
    const board = createBox(0.13, 2.7, 0.05, 0.01);
    const brace = addPart(house, board, cel("#2a2030"), [x, 1.22, 0.17]);
    brace.rotation.z = angle * 0.6;
  }
}

function addQuayLamp(canal: Object3D, x: number): void {
  const lamp = addThing(canal, [x, quayHeight, backZ - 1.1]);
  const iron = cel("#2f2a38");
  addPart(lamp, createCylinder(0.06, 0.09, 3.7, 12), iron, [0, 1.85, 0]);
  addPart(lamp, createBox(0.09, 0.09, 1, 0.02), iron, [0, 3.65, 0.42]);
  addPart(lamp, createCylinder(0.07, 0.26, 0.2, 16), iron, [0, 3.6, 0.9]);
  addDecal(
    lamp,
    createBall(0.13, 12, 8),
    flat(palette.lampCore),
    [0, 3.48, 0.9],
  );
  const cone: FlatPoint[] = [
    [-0.2, 0],
    [0.2, 0],
    [1.6, -4.4],
    [-1.6, -4.4],
  ];
  const light = flat(palette.lampLight, { opacity: 0.16 });
  addDecal(lamp, createCutout(cone), light, [0, 3.45, 0.92]);
  // On the water, the light falls apart.
  for (const [z, width] of [
    [-halfDepth + 0.35, 2.6],
    [-halfDepth + 0.8, 1.9],
    [-halfDepth + 1.3, 1.3],
    [-halfDepth + 1.9, 0.8],
  ] as const) {
    const stripe = createPanel(width, 0.12);
    layDown(addDecal(canal, stripe, flat(palette.windowLight), [x, 0.01, z]));
  }
}

function buildStart(canal: Object3D): void {
  // A jetty that nobody has on any map.
  for (let board = 0; board < 12; board++) {
    const plank = createBox(0.4, 0.09, 2 * halfDepth + 1, 0.02);
    const color = board % 3 ? palette.plank : palette.darkPlank;
    addPart(canal, plank, cel(color), [-3.2 - board * 0.44, 0.52, 0]);
  }
  for (const z of [-4, 0, 4]) {
    const post = createCylinder(0.13, 0.13, 1.7, 12);
    addPart(canal, post, cel(palette.oldWood), [-2.9, 0.5, z]);
  }
  addCrate(canal, [-4.6, 0.56, -2.6], 0.9, 0.3);
  addCrate(canal, [-5.6, 0.56, 3], 0.9, -0.2);
}

/** Lanterns on a rope: whoever gets below them has made it. */
function buildHidingPlace(canal: Object3D): void {
  const x = length;
  for (const z of [backZ + 0.3, frontZ - 0.3]) {
    const post = addThing(canal, [x, 0, z]);
    const isBack = z < 0;
    const height = isBack ? 4.4 : 1.6;
    const wood = createCylinder(0.13, 0.17, height, 12);
    addPart(post, wood, cel(palette.oldWood), [0, height / 2, 0]);
    const cap = createBox(0.42, 0.16, 0.42, 0.03);
    addPart(post, cap, cel(palette.acid), [0, height, 0]);
  }
  const count = 9;
  for (let buoy = 0; buoy < count; buoy++) {
    const z = -halfDepth + 0.6 + buoy * ((2 * halfDepth - 1.2) / (count - 1));
    const float = addThing(canal, [x, 0, z]);
    const color = buoy % 2 ? palette.bone : palette.ink;
    addPart(
      float,
      createCylinder(0.2, 0.24, 0.2, 14),
      cel(color),
      [0, 0.08, 0],
    );
    addPart(float, createBall(0.13, 12, 8), flat(palette.acid), [0, 0.26, 0]);
  }
  const sign = addThing(canal, [x, quayHeight + 2.7, backZ - 0.05]);
  const stripes = createHazardStripes(3.2, 0.7, 8);
  addPart(sign, createBox(3.4, 0.9, 0.16, 0.03), cel(palette.ink));
  addDecal(
    sign,
    createPanel(3.2, 0.7),
    cel("#ffffff", { drawing: stripes }),
    [0, 0, 0.09],
  );
  // The tunnel behind it is on no map either.
  const wall = createBox(1.4, 9, 2 * halfDepth + 9, 0.05);
  addPart(canal, wall, cel("#40545a"), [x + 17, 4.5, 0]);
  const hole = createDisc(4.4, 34);
  const mouth = addDecal(canal, hole, flat("#0b141b"), [x + 16.28, 0.4, 0]);
  mouth.rotation.y = -Math.PI / 2;
}
