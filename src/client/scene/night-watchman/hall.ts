import { type Object3D, Vector3 } from "three";
import type { Obstacle } from "../../../shared/movement.ts";
import {
  addCrate,
  addLightOnGround,
  createHazardStripes,
} from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCone,
  createCutout,
  createCylinder,
  createPanel,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { buildSack } from "./loot.ts";
import {
  backWallZ,
  box,
  exitX,
  halfDepth,
  leftWallX,
  rightWallX,
} from "./measures.ts";

/** The market hall at night, when nobody is allowed to be in it. */
export function buildHall(hall: Object3D, cover: readonly Obstacle[]): void {
  buildShell(hall);
  buildExit(hall);
  buildFrontEdge(hall);
  buildStalls(hall);
  buildCashCorner(hall);
  for (const { x, z, halfWidth, height } of cover) {
    // Low enough that everybody sees who hides behind it.
    const crate = addGroup(hall, [x, 0, z]);
    crate.scale.y = height / (halfWidth * 2);
    addCrate(crate, [0, 0, 0], halfWidth * 2, 0);
  }
}

function buildShell(hall: Object3D): void {
  const floor = createPanel(44, 30);
  layDown(addPart(hall, floor, cel("#33566a"), [0, 0, 6]));
  // Large tiles, and some of them have seen better days.
  const joint = flat("#28465a");
  for (let line = -7; line <= 7; line++) {
    const across = createPanel(0.035, 22);
    layDown(addDecal(hall, across, joint, [line * 1.6, 0.004, 4]));
  }
  for (let line = -2; line <= 6; line++) {
    const along = createPanel(26, 0.035);
    layDown(addDecal(hall, along, joint, [0, 0.004, line * 1.6 - 1]));
  }
  const random = createRandom(17);
  for (let stain = 0; stain < 9; stain++) {
    const [x, z] = [random.between(-6, 6), random.between(-3, 4.5)];
    const corners: FlatPoint[] = Array.from({ length: 9 }, (_, corner) => {
      const angle = (corner / 9) * Math.PI * 2;
      const reach = random.between(0.2, 0.55);
      return [Math.cos(angle) * reach * 1.6, Math.sin(angle) * reach];
    });
    const paint = flat(stain % 2 ? "#2d4d60" : "#3a6076");
    layDown(addDecal(hall, createCutout(corners), paint, [x, 0.008, z]));
  }
  const wall = createPanel(44, 13);
  addPart(hall, wall, cel("#284a5c"), [0, 6.5, backWallZ]);
  const base = createBox(44, 0.5, 0.14, 0.02);
  addPart(hall, base, cel("#1e394a"), [0, 0.25, backWallZ + 0.06]);
  const beam = createBox(44, 0.34, 0.4, 0.03);
  addPart(hall, beam, cel("#1d3746"), [0, 4.5, backWallZ + 0.24]);
  const right = createPanel(20, 13);
  const side = addPart(hall, right, cel("#23404f"), [rightWallX, 6.5, 5.4]);
  side.rotation.y = -Math.PI / 2;
  for (const x of [-3.9, 0.35, 4.6]) {
    const post = createBox(0.42, 13, 0.42, 0.04);
    addPart(hall, post, cel("#1d3746"), [x, 6.5, backWallZ + 0.3]);
  }
}

/** Through the open gate, the last light of the evening falls in. */
function buildExit(hall: Object3D): void {
  const wall = "#23404f";
  const [gateFront, gateBack] = [2.3, -2.7];
  const gateTop = 3.1;
  // The wall around the gate, seen from inside.
  for (const [from, to, bottom, top] of [
    [backWallZ, gateBack, 0, 13],
    [gateFront, 14, 0, 13],
    [gateBack, gateFront, gateTop, 13],
  ] as const) {
    const panel = createBox(0.3, top - bottom, to - from, 0.02);
    const part = addPart(hall, panel, cel(wall), [
      leftWallX - 0.15,
      (top + bottom) / 2,
      (from + to) / 2,
    ]);
    // The light comes from there. Without this, nobody would see anybody.
    part.castShadow = false;
  }
  const sky = createPanel(gateFront - gateBack + 3, gateTop + 1);
  const evening = addDecal(hall, sky, flat(palette.sunset), [
    leftWallX - 3.2,
    gateTop / 2,
    (gateFront + gateBack) / 2,
  ]);
  evening.rotation.y = Math.PI / 2;
  const shutter = addThing(hall);
  for (let slat = 0; slat < 4; slat++) {
    const bar = createBox(0.12, 0.24, gateFront - gateBack, 0.03);
    const color = slat % 2 ? "#7f939b" : palette.steel;
    const part = addPart(shutter, bar, cel(color), [
      leftWallX + 0.04,
      gateTop - 0.12 - slat * 0.25,
      (gateFront + gateBack) / 2,
    ]);
    part.castShadow = false;
  }
  for (const z of [gateFront + 0.12, gateBack - 0.12]) {
    const frame = createBox(0.26, gateTop + 0.1, 0.24, 0.03);
    const place = [leftWallX + 0.05, gateTop / 2, z] as const;
    addPart(hall, frame, cel(palette.orange), place).castShadow = false;
  }
  const glow: FlatPoint[] = [
    [leftWallX, 2.3],
    [leftWallX, -2.7],
    [exitX - 0.35, -halfDepth],
    [exitX + 0.1, halfDepth],
  ];
  const light = createCutout(glow.map(([x, z]) => [x, -z]));
  const evenly = flat("#ff9a3c", { opacity: 0.36 });
  layDown(addDecal(hall, light, evenly, [0, 0.012, 0]));
  addExitLine(hall);
}

/** A low curb, so that everybody sees how far they can go. */
function buildFrontEdge(hall: Object3D): void {
  const length = rightWallX - leftWallX;
  const middle = (rightWallX + leftWallX) / 2;
  const depth = 0.24;
  const curb = createBox(length, 0.16, depth, 0.03);
  const z = halfDepth + depth / 2;
  addPart(hall, curb, cel(palette.concrete), [middle, 0.08, z]);
  // Behind it, the floor is darker, because nothing happens there.
  const shade = flat(palette.ink, { opacity: 0.35 });
  const outside = createPanel(44, 8);
  layDown(addDecal(hall, outside, shade, [0, 0.01, halfDepth + 4]));
}

/** Behind it, everything is safe. */
function addExitLine(hall: Object3D): void {
  const [width, length] = [0.28, 2 * halfDepth + 0.4];
  const stripes = createHazardStripes(length, width, 18);
  const line = createPanel(length, width);
  const paint = flat("#ffffff", { drawing: stripes });
  const part = addDecal(hall, line, paint, [exitX, 0.014, 0]);
  part.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  for (const z of [-1.7, 0.15, 2]) {
    const arrow = createCutout([
      [-0.62, 0],
      [-0.1, 0.42],
      [-0.1, 0.17],
      [0.5, 0.17],
      [0.5, -0.17],
      [-0.1, -0.17],
      [-0.1, -0.42],
    ]);
    const acid = flat(palette.acid);
    layDown(addDecal(hall, arrow, acid, [exitX - 1.2, 0.016, z]));
  }
}

/** Closed for the night, with everything that nobody bothers to steal. */
function buildStalls(hall: Object3D): void {
  addShelf(hall, [-2, 0, -3.95], ["#d9641a", "#6b9a35", "#c9402a"]);
  addShelf(hall, [1.75, 0, -3.95], ["#8a5aa8", "#e2a62c", "#4c7a28"]);
  addSignboard(hall, [-1.8, 3.35, backWallZ + 0.16]);
  for (const [x, height, z, size, turn] of [
    [-5.9, 0, -3.85, 0.85, 0.2],
    [-5, 0, -3.9, 0.75, -0.15],
    [-5.6, 0.85, -3.9, 0.6, 0.5],
    [3.9, 0, -3.8, 0.9, 0.12],
  ] as const) {
    addCrate(hall, [x, height, z], size, turn);
  }
  addWindow(hall, -5.5, 2);
  addWindow(hall, 2.5, 1);
  addWindow(hall, 5.9, 3);
}

function addShelf(
  hall: Object3D,
  place: Position,
  colors: readonly string[],
): void {
  const stall = addThing(hall, place);
  const wood = cel(palette.darkPlank);
  for (const x of [-1.5, 1.5]) {
    addPart(stall, createBox(0.12, 2.5, 0.12, 0.02), wood, [x, 1.25, 0.3]);
  }
  for (const [height, depth] of [
    [0.72, 0.9],
    [1.35, 0.6],
  ] as const) {
    const board = createBox(3.2, 0.1, depth, 0.02);
    addPart(stall, board, cel(palette.plank), [0, height, 0.35 - depth / 4]);
  }
  colors.forEach((color, heap) => {
    const x = (heap - 1) * 1;
    const tray = createBox(0.86, 0.2, 0.62, 0.03);
    addPart(stall, tray, cel(palette.oldWood), [x, 0.87, 0.18]);
    for (let fruit = 0; fruit < 6; fruit++) {
      const ball = createBall(0.15, 12, 8);
      addPart(stall, ball, cel(color), [
        x - 0.27 + (fruit % 3) * 0.27,
        1.02 + Math.floor(fruit / 3) * 0.12,
        0.3 - Math.floor(fruit / 3) * 0.17,
      ]);
    }
    const box = createBox(0.7, 0.42, 0.4, 0.03);
    const cloth = heap % 2 ? "#9fb3a6" : palette.sand;
    addPart(stall, box, cel(cloth), [x, 1.6, 0.14]);
  });
  // A striped awning, rolled up halfway.
  for (let stripe = 0; stripe < 8; stripe++) {
    const cloth = createBox(0.4, 0.06, 0.95, 0.01);
    const color = stripe % 2 ? palette.bone : palette.rust;
    const strip = addPart(stall, cloth, cel(color), [
      -1.4 + stripe * 0.4,
      2.52,
      0.45,
    ]);
    strip.rotation.x = 0.35;
  }
}

/** A carrot of neon, long switched off. */
function addSignboard(hall: Object3D, place: Position): void {
  const sign = addThing(hall, place);
  addPart(sign, createBox(2.7, 0.95, 0.14, 0.04), cel(palette.signboard));
  const body = createCone(0.2, 1.2, 12);
  const part = addPart(sign, body, cel("#7a4a32"), [0.1, 0, 0.12]);
  part.rotation.z = -Math.PI / 2;
  part.scale.z = 0.4;
  for (const turn of [-0.5, 0, 0.5]) {
    const leaf = createBox(0.36, 0.08, 0.06, 0.02);
    const green = addPart(sign, leaf, cel("#46603a"), [
      -0.72 + Math.abs(turn) * 0.06,
      turn * 0.3,
      0.12,
    ]);
    green.rotation.z = -turn;
  }
}

function addWindow(hall: Object3D, x: number, bright: number): void {
  const z = backWallZ + 0.02;
  addDecal(hall, createPanel(1.9, 1.05), flat(palette.ink), [x, 3.45, z]);
  for (let pane = 0; pane < 4; pane++) {
    const color = pane === bright ? palette.windowLight : "#d9702a";
    addDecal(hall, createPanel(0.38, 0.86), flat(color), [
      x - 0.66 + pane * 0.44,
      3.45,
      z + 0.02,
    ]);
  }
}

/** The one place in here with a light on. */
function buildCashCorner(hall: Object3D): void {
  const { x, z, halfWidth: width, halfDepth: depth, height } = box;
  const desk = addThing(hall, [x, 0, z]);
  const wood = cel(palette.darkPlank);
  const body = createBox(2 * width, height - 0.42, 2 * depth, 0.04);
  addPart(desk, body, wood, [0, (height - 0.42) / 2, 0]);
  const top = createBox(2 * width + 0.16, 0.1, 2 * depth + 0.16, 0.03);
  addPart(desk, top, cel(palette.palePlank), [0, height - 0.38, 0]);
  for (const side of [-0.5, 0.5]) {
    const panel = createBox(0.05, 0.5, 0.75, 0.02);
    addPart(desk, panel, cel(palette.oldWood), [-width, 0.4, side]);
  }
  addRegister(hall, [x + 0.05, height - 0.33, z - 0.35]);
  for (const [sackX, sackZ, y] of [
    [x - 0.18, z + 0.62, height - 0.33],
    [x + 0.26, z + 0.45, height - 0.33],
    [x + 0.75, z + 1.2, 0],
    [x + 0.6, z + 1.75, 0],
    [x + 1.05, z - 1.3, 0],
  ] as const) {
    const sack = addThing(hall, [sackX, y, sackZ], sackX * 3 + sackZ);
    buildSack(sack);
  }
  addHangingLamp(hall, [x - 0.1, 3.5, z]);
  addBoardOfKeys(hall);
}

function addRegister(hall: Object3D, place: Position): void {
  const register = addThing(hall, place, -Math.PI / 2 + 0.5);
  const paint = cel(palette.rust);
  addPart(register, createBox(0.9, 0.3, 0.72, 0.04), paint, [0, 0.15, 0]);
  const keys = createBox(0.78, 0.3, 0.42, 0.04);
  addPart(register, keys, cel(palette.darkRust), [0, 0.42, 0]);
  for (let key = 0; key < 12; key++) {
    const button = createCylinder(0.045, 0.045, 0.06, 10);
    const part = addPart(register, button, cel(palette.bone), [
      -0.26 + (key % 4) * 0.17,
      0.38 + Math.floor(key / 4) * 0.1,
      0.24 - Math.floor(key / 4) * 0.03,
    ]);
    part.rotation.x = Math.PI / 2;
  }
  const display = createBox(0.62, 0.26, 0.16, 0.04);
  addPart(register, display, paint, [0, 0.72, -0.12]);
  const glass = createPanel(0.48, 0.15);
  addDecal(register, glass, flat(palette.neonGreen), [0, 0.72, -0.03]);
  // The drawer never closes anymore, there is too much in it.
  const drawer = createBox(0.8, 0.16, 0.4, 0.02);
  addPart(register, drawer, cel(palette.iron), [0, 0.12, 0.5]);
  for (let note = 0; note < 4; note++) {
    const paper = createBox(0.15, 0.03, 0.26, 0.005);
    const part = addPart(register, paper, cel(palette.leaf), [
      -0.27 + note * 0.18,
      0.22,
      0.52,
    ]);
    part.rotation.y = (note % 2) * 0.3 - 0.15;
  }
}

function addHangingLamp(hall: Object3D, [x, y, z]: Position): void {
  const lamp = addThing(hall, [x, y, z]);
  const iron = cel("#1f1a28");
  addPart(lamp, createCylinder(0.025, 0.025, 5, 6), iron, [0, 2.7, 0]);
  addPart(lamp, createCylinder(0.12, 0.55, 0.4, 24), cel("#3d6b52"));
  addDecal(
    lamp,
    createBall(0.18, 14, 10),
    flat(palette.lampCore),
    [0, -0.18, 0],
  );
  const depth = y - box.height + 0.2;
  const cone: FlatPoint[] = [
    [-0.45, 0],
    [0.45, 0],
    [1.15, -depth],
    [-1.15, -depth],
  ];
  const light = flat(palette.lampLight, { opacity: 0.17 });
  addDecal(lamp, createCutout(cone), light, [0, -0.18, 0]);
  const color = palette.lampLight;
  addLightOnGround(hall, [x, 0.012, z + 0.2], 1.7, 0.95, color, 0.24);
}

/** Next to it hangs everything a watchman needs: keys, a clock, a calendar. */
function addBoardOfKeys(hall: Object3D): void {
  const z = backWallZ + 0.12;
  const board = addThing(hall, [5.9, 1.75, z]);
  addPart(board, createBox(1.3, 0.8, 0.1, 0.03), cel(palette.plank));
  for (let hook = 0; hook < 8; hook++) {
    const key = createBox(0.06, 0.2, 0.05, 0.01);
    const color = hook % 3 ? palette.steel : palette.acid;
    addPart(board, key, cel(color), [
      -0.45 + (hook % 4) * 0.3,
      0.14 - Math.floor(hook / 4) * 0.34,
      0.08,
    ]);
  }
  const cable = createTube(
    [
      new Vector3(6.6, 4.4, z),
      new Vector3(6.75, 3, z),
      new Vector3(6.6, 1.6, z),
    ],
    { radius: 0.035, segments: 12, sides: 6 },
  );
  addPart(hall, cable, cel(palette.rubber));
}
