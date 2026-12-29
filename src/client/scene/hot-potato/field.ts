import { type Object3D, Vector3 } from "three";
import type { Yard } from "../../../shared/minigames/hot-potato.ts";
import type { Obstacle } from "../../../shared/movement.ts";
import { addCrate, addLamp, addWheel } from "../district/props.ts";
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
import {
  createBall,
  createBlock,
  createBox,
  createCapsule,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

const earth = "#8a5a34";
const trodden = "#b98a54";
const furrow = "#6a4226";
const burlap = "#d0ac6c";
const potatoColors = ["#b98a4c", "#a5753c", "#c99c5e"] as const;

/** After the harvest, somebody lit a fire in the middle of the field. */
export function buildField(plan: Object3D, yard: Yard): void {
  buildSky(plan);
  buildGround(plan, yard);
  buildFence(plan, yard);
  const [fire, ...sacks] = yard.obstacles;
  if (fire) buildFireplace(plan, fire);
  sacks.forEach((place, index) => buildSacks(plan, place, index));
  buildScarecrow(plan, -0.42 * yard.halfWidth, -yard.halfDepth - 2.6);
  buildTrailer(plan, 0.5 * yard.halfWidth, -yard.halfDepth - 3.2);
  buildShed(plan, -yard.halfWidth - 3.4, -yard.halfDepth - 3.6);
  const side = yard.halfWidth + 1.5;
  addLamp(plan, -side, -yard.halfDepth + 0.4);
  addLamp(plan, side, -yard.halfDepth + 0.4);
  for (const [x, z, turn] of [
    [-side - 0.1, -0.9, 0.1],
    [-side - 0.5, 1.1, -0.2],
    [side + 0.3, 1.5, 0.15],
  ] as const) {
    buildBale(plan, x, z, turn);
  }
  addCrate(plan, [side + 0.2, 0, -1], 1.05, 0.25);
  addCrate(plan, [side + 0.3, 1.05, -1.1], 0.8, -0.2, palette.palePlank);
}

/** The last light, hills, and a village that wants nothing to do with this. */
function buildSky(plan: Object3D): void {
  const stripes = [
    ["#f2a33a", 0],
    ["#de6a2a", 1.5],
    ["#a83c34", 2.3],
    ["#5f2a4a", 3.2],
    ["#33204a", 4.4],
  ] as const;
  for (const [color, bottom] of stripes) {
    const stripe = createPanel(110, 18);
    addDecal(plan, stripe, flat(color), [0, bottom + 9, -15 + bottom * 0.01]);
  }
  const sun = createDisc(1.1, 40);
  addDecal(plan, sun, flat("#ffd76a"), [1.2, 1.2, -14.9]);
  const { between } = createRandom(12);
  for (const [z, height, color] of [
    [-14.6, 0.95, "#7a3440"],
    [-13.6, 0.5, "#452238"],
  ] as const) {
    const hill: FlatPoint[] = [[-45, -2]];
    for (let x = -45; x <= 45; x += 5) {
      hill.push([x, height + between(-0.3, 0.3)]);
    }
    hill.push([45, -2]);
    addDecal(plan, createCutout(hill), flat(color), [0, 0, z]);
  }
  for (const [x, wide, high] of [
    [9.5, 1.1, 0.8],
    [10.9, 0.8, 1.15],
    [12.3, 1.2, 0.7],
  ] as const) {
    const house: FlatPoint[] = [
      [-wide / 2, 0],
      [wide / 2, 0],
      [wide / 2, high],
      [0, high + 0.5],
      [-wide / 2, high],
    ];
    addDecal(plan, createCutout(house), flat("#2a1830"), [x, 0.35, -13.5]);
    const window = createPanel(0.2, 0.24);
    addDecal(plan, window, flat(palette.windowLight), [x, 0.85, -13.4]);
  }
}

function buildGround(plan: Object3D, { halfWidth, halfDepth }: Yard): void {
  const ground = createPanel(90, 44);
  layDown(addPart(plan, ground, cel(earth), [0, 0, 2]));
  const { between, pick } = createRandom(61);
  const corners: FlatPoint[] = [];
  const [wide, deep] = [halfWidth + 0.25, halfDepth + 0.25];
  for (let corner = 0; corner < 64; corner++) {
    const angle = (corner / 64) * 2 * Math.PI;
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    // Almost a rectangle, as a hundred boots make it.
    const reach = Math.pow(x ** 8 + y ** 8, -1 / 8) + between(-0.03, 0.03);
    corners.push([x * reach * wide, y * reach * deep]);
  }
  layDown(addDecal(plan, createCutout(corners), cel(trodden), [0, 0.003, 0]));
  for (let patch = 0; patch < 34; patch++) {
    const spot = createDisc(between(0.12, 0.5), 9, between(0, 3));
    const paint = cel(pick(["#a87a48", "#c99a62", "#a87a48"]));
    const x = between(-halfWidth + 0.5, halfWidth - 0.5);
    const z = between(-halfDepth + 0.4, halfDepth - 0.4);
    layDown(addDecal(plan, spot, paint, [x, 0.005, z])).scale.y = 0.5;
  }
  // Rows of what nobody has dug out yet.
  for (let row = 0; row < 7; row++) {
    for (const [z, away] of [
      [-halfDepth - 1.2 - row * 1.25, 1],
      [halfDepth + 1 + row * 1.1, -1],
    ] as const) {
      if (away < 0 && row > 3) continue;
      const line = createPanel(70, 0.3);
      layDown(addDecal(plan, line, flat(furrow), [0, 0.004, z]));
      for (let plant = 0; plant < 13; plant++) {
        const x = (plant - 6) * 2.3 + between(-0.6, 0.6);
        if (between(0, 1) < 0.35) continue;
        buildPlant(plan, x, z + 0.4, between(0.7, 1.15));
      }
    }
  }
}

function buildPlant(plan: Object3D, x: number, z: number, size: number): void {
  const plant = addThing(plan, [x, 0, z], x);
  for (const [turn, lean, color] of [
    [0, 0.5, "#5f8a3c"],
    [2.1, 0.55, "#76a044"],
    [4.2, 0.45, "#507a35"],
  ] as const) {
    const leaf = createCone(0.13 * size, 0.5 * size, 5);
    const part = addPart(plant, leaf, cel(color), [
      Math.sin(turn) * 0.12 * size,
      0.2 * size,
      Math.cos(turn) * 0.12 * size,
    ]);
    part.rotation.set(Math.cos(turn) * lean, 0, -Math.sin(turn) * lean);
  }
}

/** Crooked posts and two rails. In front, it would only be in the way. */
function buildFence(plan: Object3D, { halfWidth, halfDepth }: Yard): void {
  const { between } = createRandom(8);
  const wood = cel("#a8794a");
  const dark = cel("#8a5f38");
  const back = addThing(plan, [0, 0, -halfDepth - 0.12]);
  const count = Math.round(halfWidth);
  for (let post = -count; post <= count; post++) {
    const x = (post / count) * (halfWidth + 0.2);
    const height = 0.95 + between(-0.08, 0.14);
    const shape = createBox(0.17, height, 0.17, 0.02);
    const part = addPart(back, shape, dark, [x, height / 2, 0]);
    part.rotation.z = between(-0.07, 0.07);
  }
  for (const y of [0.36, 0.72]) {
    const rail = createBox(2 * halfWidth + 0.7, 0.13, 0.07, 0.02);
    addPart(back, rail, wood, [0, y, 0.11]).rotation.z = 0.004;
  }
  for (const end of [-1, 1]) {
    const flank = addThing(plan, [end * (halfWidth + 0.12), 0, 0]);
    for (const z of [-0.8, 0, 0.8]) {
      const height = 0.9 + between(-0.08, 0.1);
      const shape = createBox(0.17, height, 0.17, 0.02);
      addPart(flank, shape, dark, [0, height / 2, z * halfDepth]);
    }
    for (const y of [0.36, 0.7]) {
      const rail = createBox(0.07, 0.13, 2 * halfDepth, 0.02);
      addPart(flank, rail, wood, [-end * 0.11, y, 0]);
    }
  }
  const kerb = createCylinder(0.1, 0.1, 2 * halfWidth + 0.5, 10);
  const log = addPart(plan, kerb, wood, [0, 0.09, halfDepth + 0.13]);
  log.rotation.z = Math.PI / 2;
}

/** Stones around it, and wood that is too wet. The flames move on their own. */
function buildFireplace(plan: Object3D, { x, z }: Obstacle): void {
  const place = addThing(plan, [x, 0, z]);
  const { between, pick } = createRandom(5);
  const ash = createCylinder(0.72, 0.78, 0.12, 24);
  addPart(place, ash, cel("#3a2c30"), [0, 0.06, 0]);
  for (let stone = 0; stone < 11; stone++) {
    const angle = (stone / 11) * 2 * Math.PI;
    const shape = createBall(between(0.2, 0.26), 8, 6);
    const color = pick(["#8d8a94", "#a09ca4", "#76727e"]);
    const part = addPart(place, shape, cel(color), [
      Math.sin(angle) * 0.72,
      0.16,
      Math.cos(angle) * 0.72,
    ]);
    part.scale.y = 0.8;
  }
  for (let log = 0; log < 6; log++) {
    const angle = (log / 6) * 2 * Math.PI + 0.3;
    const [side, front] = [Math.sin(angle), Math.cos(angle)];
    const from = new Vector3(side * 0.55, 0.12, front * 0.55);
    const to = new Vector3(-side * 0.1, 0.95, -front * 0.1);
    const color = log % 2 ? palette.oldWood : "#5c3a1e";
    addRod(place, from, to, [0.1, 0.075], cel(color));
  }
  const glow = createDisc(1.9, 40);
  const warm = flat("#ff9a1f", { opacity: 0.28 });
  layDown(addDecal(plan, glow, warm, [x, 0.008, z]));
}

/** Two sacks that lean against each other, full to the top. */
function buildSacks(
  plan: Object3D,
  { x, z, halfWidth, halfDepth, height }: Obstacle,
  index: number,
): void {
  const sacks = addThing(plan, [x, 0, z]);
  const { between, pick } = createRandom(40 + index);
  for (const side of [-1, 1]) {
    const middle = (side * halfWidth) / 2;
    const tall = height * (side === (index % 2 ? 1 : -1) ? 0.96 : 0.8);
    const radius = halfWidth * 0.54;
    const body = createCapsule(radius, tall - radius * 1.5, 20);
    const part = addPart(sacks, body, cel(burlap), [middle, tall / 2, 0]);
    part.scale.z = (halfDepth / radius) * 0.94;
    part.rotation.z = -side * 0.06;
    const patch = createBox(0.3, 0.24, 0.04, 0.01);
    const spot = addPart(sacks, patch, cel("#b98f50"), [
      middle + side * 0.06,
      tall * 0.42,
      halfDepth * 0.93,
    ]);
    spot.rotation.z = between(-0.3, 0.3);
    const rim = createCylinder(radius * 0.82, radius * 0.7, 0.16, 18);
    addPart(sacks, rim, cel("#e2c48a"), [middle, tall - 0.06, 0]).scale.z =
      (halfDepth / radius) * 0.9;
    for (let potato = 0; potato < 6; potato++) {
      const angle = (potato / 5) * 2 * Math.PI;
      const reach = potato === 5 ? 0 : radius * 0.45;
      addPotato(sacks, pick(potatoColors), 0.15, [
        middle + Math.sin(angle) * reach,
        tall + (potato === 5 ? 0.12 : 0.02),
        Math.cos(angle) * reach,
      ]);
    }
  }
}

function addPotato(
  thing: Object3D,
  color: string,
  radius: number,
  place: readonly [number, number, number],
): void {
  const part = addPart(thing, createBall(radius, 9, 7), cel(color), place);
  part.scale.set(1.25, 0.9, 0.95);
  part.rotation.y = place[0] * 9 + place[2] * 5;
}

/** Nobody has seen a crow here for years. Nobody else, either. */
function buildScarecrow(plan: Object3D, x: number, z: number): void {
  const crow = addThing(plan, [x, 0, z], 0.12);
  const wood = cel("#8a5f38");
  addPart(crow, createCylinder(0.08, 0.1, 2.7, 10), wood, [0, 1.35, 0]);
  const arm = createCylinder(0.06, 0.06, 2.6, 10);
  addPart(crow, arm, wood, [0, 1.95, 0]).rotation.z = Math.PI / 2 + 0.05;
  const coat: FlatPoint[] = [
    [-0.62, 0.9],
    [-0.3, 0.78],
    [0.1, 0.92],
    [0.6, 0.8],
    [0.46, 1.8],
    [1.05, 1.76],
    [1.08, 2.14],
    [0.4, 2.24],
    [-0.4, 2.24],
    [-1.06, 2.2],
    [-1.02, 1.8],
    [-0.46, 1.84],
  ];
  addPart(crow, createSlab(coat, 0.26), cel("#2f7f92"), [0, 0, -0.1]);
  for (const y of [1.2, 1.5, 1.8]) {
    const knob = createCylinder(0.05, 0.05, 0.04, 10);
    const part = addPart(crow, knob, cel(palette.acid), [0.04, y, 0.18]);
    part.rotation.x = Math.PI / 2;
  }
  const scarf = createBox(0.72, 0.18, 0.4, 0.07);
  addPart(crow, scarf, cel(palette.red), [0, 2.3, 0.02]);
  const head = createBall(0.36, 18, 14);
  addPart(crow, head, cel("#ef8a24"), [0, 2.66, 0]).scale.set(1.12, 0.92, 1);
  for (const side of [-1, 1]) {
    const eye: FlatPoint[] = [
      [-0.09, 0],
      [0.09, 0.03 * side],
      [0.01 * side, 0.13],
    ];
    const place = [side * 0.15, 2.68, 0.36] as const;
    addDecal(crow, createCutout(eye), flat(palette.ink), place);
  }
  const mouth: FlatPoint[] = [
    [-0.2, 0.03],
    [-0.1, -0.06],
    [-0.04, -0.01],
    [0.03, -0.07],
    [0.1, -0.01],
    [0.2, 0.05],
    [0.06, -0.14],
    [-0.1, -0.13],
  ];
  addDecal(crow, createCutout(mouth), flat(palette.ink), [0, 2.56, 0.37]);
  const brim = createCylinder(0.56, 0.56, 0.06, 24);
  addPart(crow, brim, cel("#6a4a2a"), [0, 2.95, 0]).rotation.z = -0.12;
  const hat = createCylinder(0.26, 0.34, 0.36, 20);
  addPart(crow, hat, cel("#7a5630"), [0.03, 3.13, 0]).rotation.z = -0.12;
}

/** The harvest of the whole year. It is worth about eight cash. */
function buildTrailer(plan: Object3D, x: number, z: number): void {
  const trailer = addThing(plan, [x, 0, z], -0.06);
  const [width, depth] = [4.4, 1.8];
  const green = cel("#3f7a52");
  const floor = createBox(width, 0.16, depth, 0.03);
  addPart(trailer, floor, cel("#2a4a38"), [0, 0.86, 0]);
  for (const end of [-1, 1]) {
    for (let board = 0; board < 3; board++) {
      const y = 1.06 + board * 0.29;
      const long = createBox(width, 0.25, 0.08, 0.02);
      addPart(trailer, long, green, [0, y, (end * depth) / 2]);
      const short = createBox(0.08, 0.25, depth, 0.02);
      addPart(trailer, short, green, [(end * width) / 2, y, 0]);
    }
    for (const at of [-1.3, 1.3]) {
      const post = createBox(0.12, 1, 0.06, 0.02);
      const place = [at, 1.32, (end * depth) / 2 + end * 0.05] as const;
      addPart(trailer, post, cel("#2a4a38"), place);
    }
  }
  for (const at of [-1.35, 1.35]) {
    addWheel(
      trailer,
      [at, 0.52, depth / 2 + 0.06],
      { radius: 0.52, width: 0.26, sides: 26 },
      { radius: 0.2, width: 0.32 },
    );
  }
  const { between, pick } = createRandom(77);
  for (let potato = 0; potato < 60; potato++) {
    const row = between(-1, 1);
    const across = between(-1, 1);
    const height = 1.72 + 0.62 * (1 - row * row) * (1 - across * across * 0.6);
    addPotato(trailer, pick(potatoColors), between(0.18, 0.27), [
      row * (width / 2 - 0.25),
      height,
      across * (depth / 2 - 0.2),
    ]);
  }
  const pole = createCylinder(0.05, 0.05, 2, 10);
  addPart(trailer, pole, cel("#2a4a38"), [width / 2 + 0.9, 0.7, 0]).rotation.z =
    Math.PI / 2 - 0.16;
}

function buildShed(plan: Object3D, x: number, z: number): void {
  const shed: Thing = addThing(plan, [x, 0, z], 0.22);
  const [width, height, depth] = [3.6, 2.5, 2.6];
  const boards = 9;
  for (let board = 0; board < boards; board++) {
    const wide = width / boards;
    const shape = createBox(wide - 0.02, height, depth, 0.02);
    const color = board % 3 ? "#8c4a35" : "#a35c42";
    const at = (board + 0.5) * wide - width / 2;
    addPart(shed, shape, cel(color), [at, height / 2, 0]);
  }
  for (const side of [-1, 1]) {
    const roof = createBox(width / 2 + 0.55, 0.14, depth + 0.5, 0.03);
    const place = [side * (width / 4 + 0.05), height + 0.5, 0] as const;
    addPart(shed, roof, cel("#3a2b3c"), place).rotation.z = -side * 0.5;
  }
  const gable: FlatPoint[] = [
    [-width / 2, 0],
    [width / 2, 0],
    [0, 1],
  ];
  const top = createSlab(gable, 0.1);
  addPart(shed, top, cel("#8c4a35"), [0, height, depth / 2 - 0.1]);
  const door = createBox(1.1, 1.9, 0.08, 0.02);
  addPart(shed, door, cel("#5b3420"), [-0.6, 0.95, depth / 2 + 0.05]);
  const window = createPanel(0.75, 0.7);
  const light = flat(palette.windowLight);
  addDecal(shed, window, light, [0.9, 1.5, depth / 2 + 0.02]);
  for (const turn of [0, Math.PI / 2]) {
    const bar = createBlock(0.8, 0.07, 0.06);
    const part = addPart(shed, bar, cel("#5b3420"), [
      0.9,
      1.5,
      depth / 2 + 0.05,
    ]);
    part.rotation.z = turn;
  }
}

function buildBale(plan: Object3D, x: number, z: number, turn: number): void {
  const bale = addThing(plan, [x, 0, z], turn);
  const straw = createBox(1.25, 0.8, 0.95, 0.12);
  addPart(bale, straw, cel("#e0b44a"), [0, 0.4, 0]);
  for (const side of [-0.3, 0.3]) {
    const string = createBox(0.05, 0.83, 0.98, 0.02);
    addPart(bale, string, cel("#a8442c"), [side, 0.4, 0]);
  }
  const { between } = createRandom(Math.round(90 + x * 3));
  for (let stalk = 0; stalk < 9; stalk++) {
    const shape = createBlock(0.03, 0.03, between(0.2, 0.36));
    const part = addPart(bale, shape, cel("#f2cf72"), [
      between(-0.6, 0.6),
      0.8,
      between(-0.4, 0.4),
    ]);
    part.rotation.set(between(-0.4, 0.4), between(0, 3), 0);
  }
}
