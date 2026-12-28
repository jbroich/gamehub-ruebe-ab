import { type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { addHangingLamp, addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import {
  lampY,
  ringBackZ,
  ringFrontZ,
  ringHalfWidth,
  wallZ,
  yardY,
} from "./measures.ts";

const ringDepth = ringFrontZ - ringBackZ;
const ringCenterZ = (ringFrontZ + ringBackZ) / 2;
const ropeHeights = [0.42, 0.78, 1.14];
const postHeight = 1.32;

/** The yard behind the market, where nobody asks questions. Nothing here moves. */
export function buildYard(yard: Object3D): void {
  addGround(yard);
  addHall(yard);
  addSky(yard);
  addRing(yard);
  const cable = addHangingLamp(yard, [0, lampY, -0.35], 0);
  cable.castShadow = false;
  for (const [x, z] of [
    [-4.5, 0.9],
    [-5.2, 0],
    [4.6, 0.7],
    [5.3, 1.5],
  ] as const) {
    addStandingBarrel(yard, [x, yardY, z]);
  }
}

function addGround(yard: Object3D): void {
  const street = createPanel(60, 24);
  layDown(addPart(yard, street, cel("#36606e"), [0, yardY, 2]));
  const random = createRandom(12);
  for (let crack = 0; crack < 9; crack++) {
    let from = new Vector3(
      random.between(-6, 6),
      yardY + 0.012,
      random.between(1.9, 4),
    );
    const direction = random.between(0, 6.28);
    for (let piece = 0; piece < 3; piece++) {
      const turn = direction + random.between(-0.8, 0.8);
      const way = new Vector3(Math.cos(turn), 0, Math.sin(turn));
      const to = from.clone().addScaledVector(way, 0.3);
      addRod(yard, from, to, [0.014, 0.01], cel(palette.ink));
      from = to;
    }
  }
}

function addHall(yard: Object3D): void {
  const hall = addThing(yard, [0, yardY, wallZ]);
  addPart(hall, createBox(26, 4.3, 1, 0.03), cel("#74402f"), [0, 2.15, 0]);
  addPart(hall, createBox(26.4, 0.26, 1.3, 0.03), cel("#33202b"), [0, 4.4, 0]);
  const random = createRandom(6);
  for (let brick = 0; brick < 60; brick++) {
    const shape = createPanel(random.between(0.25, 0.5), 0.05);
    const [x, y] = [random.between(-9, 9), random.between(0.4, 4.1)];
    addDecal(hall, shape, flat("#4c2622"), [x, y, 0.506]);
  }
  addGate(hall, -5.4, true);
  addGate(hall, 0, false);
  addGate(hall, 5.4, true);
  for (const x of [-2.75, 2.75]) {
    addDecal(hall, createPanel(1.5, 1.05), flat(palette.ink), [x, 2.9, 0.51]);
    for (const side of [-1, 1]) {
      const color = x * side > 0 ? palette.sunset : palette.windowLight;
      const pane = createPanel(0.62, 0.86);
      addDecal(hall, pane, flat(color), [x + side * 0.36, 2.9, 0.52]);
    }
  }
}

function addGate(hall: Object3D, x: number, isOpen: boolean): void {
  addPart(hall, createBox(2.9, 3, 0.2, 0.03), cel("#241822"), [x, 1.5, 0.5]);
  const slatCount = isOpen ? 3 : 11;
  if (isOpen) {
    const light = createPanel(2.5, 2.8);
    addDecal(hall, light, flat(palette.windowLight), [x, 1.4, 0.61]);
    for (const [left, width, height] of [
      [-0.8, 0.7, 1.2],
      [0.1, 0.8, 0.7],
      [0.85, 0.6, 1.6],
    ] as const) {
      const goods = createPanel(width, height);
      addDecal(hall, goods, flat("#5a2a18"), [x + left, height / 2, 0.62]);
    }
  }
  for (let slat = 0; slat < slatCount; slat++) {
    const color = slat % 2 ? "#5f7277" : "#6f858b";
    const shape = createBox(2.5, 0.23, 0.08, 0.02);
    addPart(hall, shape, cel(color), [x, 2.75 - slat * 0.25, 0.64]);
  }
}

/** The sun goes down in stripes, as everywhere in the district. */
function addSky(yard: Object3D): void {
  for (const [color, bottom, height] of [
    ["#ef8a24", 3, 2.2],
    ["#d1531f", 5.2, 1.4],
    ["#96301f", 6.6, 1.6],
    ["#5a1f2c", 8.2, 6],
  ] as const) {
    const stripe = createPanel(70, height);
    addPart(yard, stripe, flat(color), [0, bottom + height / 2, wallZ - 6]);
  }
}

/** Pallets, a sheet of old boards and three ropes that hold nobody. */
function addRing(yard: Object3D): void {
  const base = addThing(yard, [0, 0, ringCenterZ]);
  const width = 2 * ringHalfWidth;
  const boardCount = 9;
  const boardDepth = ringDepth / boardCount;
  for (let board = 0; board < boardCount; board++) {
    const color = board % 3 ? palette.plank : palette.palePlank;
    const shape = createBox(width + 0.3, 0.09, boardDepth * 0.95, 0.02);
    addPart(base, shape, cel(color), [
      0,
      -0.045,
      -ringDepth / 2 + (board + 0.5) * boardDepth,
    ]);
  }
  for (let block = 0; block < 5; block++) {
    const x = (block / 4 - 0.5) * width;
    const shape = createBox(0.42, -yardY - 0.09, ringDepth, 0.02);
    addPart(base, shape, cel(palette.oldWood), [x, yardY / 2 - 0.045, 0]);
  }
  addRingMarks(yard);
  for (const x of [-ringHalfWidth, ringHalfWidth]) {
    for (const z of [ringBackZ, ringFrontZ]) addPost(yard, x, z);
  }
  addRopes(yard);
}

/** Somebody has painted a circle with what was left in the bucket. */
function addRingMarks(yard: Object3D): void {
  const circle = createRing(0.95, 0.055, 6, 48);
  const paint = flat(palette.bone, { isPulledForward: true });
  const line = addDecal(yard, circle, paint, [0, 0.004, 0.1]);
  layDown(line).scale.set(1, 0.72, 0.05);
  const random = createRandom(4);
  for (let stain = 0; stain < 7; stain++) {
    const spot = createDisc(random.between(0.05, 0.16), 14);
    const place = [
      random.between(-2.1, 2.1),
      0.006,
      random.between(-0.9, 1.4),
    ] as const;
    const color = stain % 3 ? palette.darkPlank : palette.darkRust;
    layDown(addDecal(yard, spot, flat(color), place)).scale.y = 0.6;
  }
}

function addPost(yard: Object3D, x: number, z: number): void {
  const post: Thing = addThing(yard, [x, 0, z]);
  const iron = cel(x < 0 ? palette.rust : palette.blue);
  const shape = createCylinder(0.085, 0.085, postHeight - yardY, 14);
  addPart(post, shape, cel(palette.iron), [0, (postHeight + yardY) / 2, 0]);
  // An old tire around every corner, so that at least the corner stays whole.
  for (const height of [0.3, 0.62, 0.94]) {
    const pad = createCylinder(0.17, 0.17, 0.27, 16);
    addPart(post, pad, iron, [0, height, 0]);
  }
  addPart(post, createBall(0.13, 14, 10), cel(palette.acid), [
    0,
    postHeight,
    0,
  ]);
}

/** The front has none, because that is where everybody wants to look. */
function addRopes(yard: Object3D): void {
  const [left, right] = [-ringHalfWidth, ringHalfWidth];
  for (const [index, height] of ropeHeights.entries()) {
    const ropes = addThing(yard);
    const paint = cel(index === 1 ? palette.red : palette.bone);
    // Everybody leans on the ropes, so they hang through a little.
    const sag = height - 0.07;
    const points: [Vector3, Vector3][] = [
      [new Vector3(left, height, ringBackZ), new Vector3(0, sag, ringBackZ)],
      [new Vector3(0, sag, ringBackZ), new Vector3(right, height, ringBackZ)],
    ];
    for (const x of [left, right]) {
      points.push([
        new Vector3(x, height, ringBackZ),
        new Vector3(x, height, ringFrontZ),
      ]);
    }
    for (const [from, to] of points) addRod(ropes, from, to, 0.034, paint);
  }
}
