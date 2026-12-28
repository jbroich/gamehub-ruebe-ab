import { Group, type Object3D } from "three";
import { ratRace, type Yard } from "../../../shared/minigames/rat-race.ts";
import { addCrate, createHazardStripes } from "../district/props.ts";
import { sky } from "../district/sky.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  layDown,
  type Position,
  toVector,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom, type Random } from "../shapes/random.ts";

/** Behind the race, with room for everything that lies around. */
const wallZ = -6.6;
const curbZ = 5.15;
/** That is where they are if the yard reaches this far to both sides. */
const usualHalfDepth = 4.2;
const wallHeight = 11;
const from = -57;
const to = ratRace.length + 34;
/** Every house is that wide. */
const houseWidth = 11;

const bricks = ["#8a4630", "#7a3f38", "#94573a", "#6d3a33"] as const;

/** The backyards of the food alley, one after the other. Nothing moves here. */
export function buildBackyard(yard: Object3D, { halfDepth }: Yard): void {
  const random = createRandom(77);
  const length = to - from;
  const middle = (from + to) / 2;
  const ground = createPanel(length, 60);
  layDown(addPart(yard, ground, cel("#4b6f72"), [middle, 0, 21]));
  // Six rats need more room, and everything around it moves aside.
  const [front, back] = [new Group(), new Group()];
  front.position.z = halfDepth - usualHalfDepth;
  back.position.z = -front.position.z;
  yard.add(front, back);
  buildCurb(front);
  for (let x = from; x < to; x += houseWidth) {
    buildHouse(back, x + houseWidth / 2, Math.round(x / houseWidth), random);
  }
  // Far behind the start, the same evening as everywhere in the district.
  const evening = createPanel(150, 84);
  const horizon = addDecal(yard, evening, flat("#ffffff", { drawing: sky }), [
    from - 1,
    -14,
    40,
  ]);
  horizon.rotation.y = Math.PI / 2;
  addPavement(yard, random);
  buildStart(yard, halfDepth);
  buildFinish(yard, halfDepth);
}

function buildCurb(yard: Object3D): void {
  for (let x = from; x < to; x += 2.2) {
    const stone = createBox(2.12, 0.2, 0.42, 0.03);
    const color = Math.round(x) % 2 ? "#93a39a" : palette.concrete;
    addPart(yard, stone, cel(color), [x + 1.1, 0.06, curbZ]);
  }
  for (let x = from; x < to; x += 4.4) {
    const slab = createPanel(4.3, 9);
    layDown(addPart(yard, slab, cel("#3d5d62"), [x + 2.2, 0.03, curbZ + 4.75]));
  }
}

/** Cracks, covers and puddles, so that everybody sees how fast it goes. */
function addPavement(yard: Object3D, random: Random): void {
  const { between } = random;
  for (let x = from; x < to; x += 1.55) {
    const z = between(-5.4, 4.4);
    const crack = createCutout([
      [0, 0],
      [between(0.3, 0.7), between(0.05, 0.25)],
      [between(0.8, 1.5), between(-0.2, 0.1)],
      [between(0.5, 0.75), between(-0.02, 0.12)],
    ]);
    layDown(addDecal(yard, crack, flat("#2c484d"), [x, 0.004, z]));
  }
  for (let x = from + 3; x < to; x += 6.7) {
    addPaper(yard, x + between(-2, 2), between(-4, 4), between(0, 3));
  }
  for (let x = from + 6; x < to; x += 13) {
    const cover = addThing(yard, [x + between(-3, 3), 0, between(-3, 3)]);
    addPart(cover, createCylinder(0.62, 0.62, 0.03, 26), cel(palette.slate));
    for (const reach of [0.5, 0.28]) {
      const ring = createRing(reach, 0.025, 5, 26);
      layDown(addPart(cover, ring, cel(palette.iron), [0, 0.016, 0]));
    }
  }
  for (let x = from + 2; x < to; x += 9) {
    const puddle = createDisc(between(0.6, 1.2), 16);
    const place = [x + between(-3, 3), 0.006, between(-5, 4)] as const;
    layDown(addDecal(yard, puddle, flat("#2d5562"), place)).scale.y = 0.5;
    const light = createPanel(between(0.4, 0.8), 0.06);
    layDown(
      addDecal(yard, light, flat(palette.sunset), [
        place[0],
        0.01,
        place[2] + 0.1,
      ]),
    );
  }
}

/** Yesterday's news. */
function addPaper(yard: Object3D, x: number, z: number, turn: number): void {
  const page = addThing(yard, [x, 0.008, z], turn);
  const add = (width: number, height: number, place: Position, color: string) =>
    layDown(addDecal(page, createPanel(width, height), flat(color), place));
  add(0.56, 0.4, [0, 0, 0], palette.ink);
  add(0.52, 0.36, [0, 0.003, 0], "#cfc7ae");
  add(0.42, 0.06, [0, 0.006, -0.1], "#4d4450");
  for (const row of [0.01, 0.07, 0.13]) {
    add(0.2, 0.02, [-0.12, 0.006, row], "#8a8478");
    add(0.18, 0.02, [0.14, 0.006, row], "#8a8478");
  }
}

function buildHouse(
  yard: Object3D,
  x: number,
  number: number,
  random: Random,
): void {
  const { between, pick } = random;
  const kind = ((number % 4) + 4) % 4;
  const color = bricks[kind] ?? bricks[0];
  const house = addThing(yard, [x, 0, wallZ]);
  const wall = createBox(houseWidth - 0.06, wallHeight, 0.6, 0.03);
  addPart(house, wall, cel(color), [0, wallHeight / 2, -0.3]);
  const plinth = createBox(houseWidth, 0.7, 0.2, 0.03);
  addPart(house, plinth, cel("#4d4450"), [0, 0.35, 0.06]);
  const mortar = flat("#5a2a22");
  for (let brick = 0; brick < 26; brick++) {
    const row = 0.95 + Math.floor(between(0, 26)) * 0.24;
    const stroke = createPanel(between(0.3, 0.7), 0.035);
    const place = between(-houseWidth / 2 + 0.6, houseWidth / 2 - 0.6);
    addDecal(house, stroke, mortar, [place, row, 0.012]);
  }
  for (const [column, left] of [-3.7, 0, 3.7].entries()) {
    const isDoor = column === (kind + 1) % 3;
    if (isDoor) buildDoor(yard, x + left, kind);
    else buildWindow(house, left, 2.35, (number + column) % 3);
    buildWindow(house, left, 5.6, (number + column * 2 + 1) % 3);
  }
  if (kind === 0) buildFireEscape(yard, x - 3.7);
  if (kind === 2) addNeon(house, x);
  const pipe = createCylinder(0.09, 0.09, wallHeight, 10);
  addPart(yard, pipe, cel(palette.darkTeal), [
    x + houseWidth / 2 - 0.35,
    wallHeight / 2,
    wallZ + 0.16,
  ]);
  if (kind % 2 === 1) buildLaundry(yard, x, random);
  const place = x + (kind === 1 ? 2 : -1.9);
  if (kind === 3) buildDrums(yard, x + 1.7);
  else {
    addCrate(
      yard,
      [place, 0, wallZ + 1],
      pick([0.8, 0.95]),
      between(-0.3, 0.3),
    );
    addCrate(yard, [place + 1, 0, wallZ + 0.85], 0.7, between(-0.4, 0.4));
    if (kind === 0) {
      addCrate(yard, [place + 0.3, 0.88, wallZ + 0.9], 0.62, 0.4);
    }
  }
}

function buildWindow(
  house: Object3D,
  x: number,
  y: number,
  light: number,
): void {
  const frame = createBox(1.7, 1.8, 0.12, 0.03);
  addPart(house, frame, cel("#33262f"), [x, y, 0.03]);
  const colors = ["#2a4a5c", palette.windowLight, palette.sunset];
  for (const side of [-1, 1]) {
    for (const row of [-1, 1]) {
      const pane = createPanel(0.68, 0.72);
      const isDark = light === 1 && side + row === 0;
      const color = isDark ? "#e8a51e" : (colors[light] ?? "");
      addDecal(house, pane, flat(color), [
        x + side * 0.39,
        y + row * 0.42,
        0.1,
      ]);
    }
  }
  const sill = createBox(1.9, 0.14, 0.34, 0.03);
  addPart(house, sill, cel(palette.concrete), [x, y - 0.96, 0.14]);
}

function buildDoor(yard: Object3D, x: number, kind: number): void {
  const door = addThing(yard, [x, 0, wallZ]);
  const frame = createBox(1.6, 2.7, 0.16, 0.03);
  addPart(door, frame, cel("#33262f"), [0, 1.35, 0.04]);
  const colors = [palette.darkTeal, palette.teal, "#8c3a28", "#5d7a45"];
  const leaf = createBox(1.24, 2.4, 0.1, 0.03);
  addPart(door, leaf, cel(colors[kind] ?? palette.teal), [0, 1.22, 0.12]);
  addDecal(
    door,
    createPanel(0.6, 0.5),
    flat(palette.windowLight),
    [0, 1.8, 0.18],
  );
  const knob = createBall(0.06, 10, 8);
  addPart(door, knob, cel(palette.acid), [0.45, 1.15, 0.2]);
  for (const [step, depth] of [0.9, 0.5].entries()) {
    const block = createBox(1.9, 0.16, depth, 0.03);
    addPart(door, block, cel(palette.concrete), [
      0,
      0.08 + step * 0.16,
      depth / 2 + 0.1,
    ]);
  }
  // A lamp above every door. Nobody likes to be here in the dark.
  const shade = createCylinder(0.06, 0.3, 0.2, 18);
  addPart(door, shade, cel(palette.iron), [0, 3.12, 0.36]);
  addDecal(door, createBall(0.12, 12, 8), flat(palette.lampCore), [0, 3, 0.36]);
  const cone: FlatPoint[] = [
    [-0.25, 0],
    [0.25, 0],
    [1.25, -2.9],
    [-1.25, -2.9],
  ];
  const light = flat(palette.lampLight, { opacity: 0.17 });
  addDecal(door, createCutout(cone), light, [0, 3, 0.37]);
  const pool = createDisc(1.5, 30);
  layDown(
    addDecal(yard, pool, flat(palette.lampLight, { opacity: 0.22 }), [
      x,
      0.018,
      wallZ + 1.1,
    ]),
  ).scale.y = 0.62;
}

function buildFireEscape(yard: Object3D, x: number): void {
  const iron = cel(palette.iron);
  const stairs = addThing(yard, [x, 0, wallZ + 0.62]);
  addPart(stairs, createBox(3, 0.1, 1, 0.02), iron, [0, 4, 0]);
  for (const side of [-1, 1]) {
    addPart(stairs, createBox(0.08, 1, 0.08, 0.02), iron, [
      side * 1.45,
      4.5,
      0.45,
    ]);
    const leg = createBox(0.07, 1.2, 0.07, 0.02);
    const brace = addPart(stairs, leg, iron, [side * 1.2, 3.6, 0]);
    brace.rotation.x = 0.7;
  }
  addPart(stairs, createBox(3, 0.07, 0.07, 0.02), iron, [0, 5, 0.45]);
  for (let step = 0; step < 9; step++) {
    const rung = createBox(0.62, 0.05, 0.2, 0.01);
    addPart(stairs, rung, cel(palette.slate), [
      1.2 - step * 0.02,
      3.7 - step * 0.27,
      0.32,
    ]);
  }
  for (const side of [-1, 1]) {
    addRod(
      stairs,
      toVector([1.2 + side * 0.32, 4, 0.32]),
      toVector([1.05 + side * 0.32, 1.35, 0.32]),
      0.035,
      iron,
    );
  }
}

/** Whoever lives here has nothing to hide, and nothing to wear. */
function buildLaundry(yard: Object3D, x: number, random: Random): void {
  const [height, z] = [4.35, wallZ + 1.05];
  const [left, right] = [x - 5.1, x + 4.9];
  const rope = cel(palette.bone);
  const middle = toVector([x, height - 0.35, z]);
  addRod(yard, toVector([left, height, z - 0.5]), middle, 0.018, rope);
  addRod(yard, middle, toVector([right, height, z - 0.5]), 0.018, rope);
  const colors = [palette.bone, palette.rust, palette.blue, palette.acid];
  for (let piece = 0; piece < 5; piece++) {
    const place = x - 3.4 + piece * 1.65;
    const sag = 0.35 * (1 - Math.abs(place - x) / 5);
    const cloth = addThing(yard, [place, height - sag - 0.02, z - 0.1]);
    const color = cel(colors[(piece + Math.round(x)) & 3] ?? palette.bone);
    const width = random.between(0.55, 0.85);
    if (piece % 2 === 0) {
      const shirt = createCutout([
        [-width / 2, 0],
        [width / 2, 0],
        [width / 2 + 0.28, -0.3],
        [width / 2 + 0.1, -0.46],
        [width / 2, -0.34],
        [width / 2 - 0.04, -0.98],
        [-width / 2 + 0.04, -0.98],
        [-width / 2, -0.34],
        [-width / 2 - 0.1, -0.46],
        [-width / 2 - 0.28, -0.3],
      ]);
      addPart(cloth, shirt, color);
    } else {
      const trousers = createCutout([
        [-0.3, 0],
        [0.3, 0],
        [0.34, -1.15],
        [0.08, -1.15],
        [0, -0.42],
        [-0.08, -1.15],
        [-0.34, -1.15],
      ]);
      addPart(cloth, trousers, color);
    }
  }
}

function addNeon(house: Object3D, seed: number): void {
  const sign = addThing(house, [1.6, 3.95, 0.3]);
  addPart(sign, createBox(2.6, 0.85, 0.2, 0.04), cel(palette.signboard));
  const color = Math.round(seed) % 2 ? palette.neonBlue : palette.neonOrange;
  // A knife and a fork, which is all this place promises.
  for (const [x, width] of [
    [-0.75, 0.9],
    [0.55, 1.1],
  ] as const) {
    addDecal(sign, createBlock(width, 0.09, 0.05), flat(color), [x, 0, 0.13]);
  }
  for (const y of [-0.16, 0, 0.16]) {
    addDecal(sign, createBlock(0.4, 0.05, 0.05), flat(palette.neonYellow), [
      -0.35,
      y,
      0.13,
    ]);
  }
}

function buildDrums(yard: Object3D, x: number): void {
  for (const [left, z, color] of [
    [0, 0.85, "#2c93b8"],
    [1, 1, palette.rust],
    [0.5, 0.45, "#4f6a40"],
  ] as const) {
    const drum = addThing(yard, [x + left, 0, wallZ + z + 0.1]);
    const body = createCylinder(0.42, 0.42, 1.15, 26);
    addPart(drum, body, cel(color), [0, 0.575, 0]);
    for (const y of [0.06, 0.58, 1.1]) {
      const hoop = createCylinder(0.45, 0.45, 0.08, 26);
      addPart(drum, hoop, cel(palette.iron), [0, y, 0]);
    }
  }
}

function buildStart(yard: Object3D, halfDepth: number): void {
  const line = createPanel(0.24, 2 * halfDepth + 1.4);
  layDown(addDecal(yard, line, flat(palette.bone), [1.15, 0.012, 0]));
  // The cages they came in. Nobody gets them back in there.
  for (const [x, z, turn] of [
    [-3.6, -halfDepth - 0.7, 0.15],
    [-5.4, -halfDepth - 0.4, -0.2],
    [-4.4, halfDepth + 0.55, -0.1],
  ] as const) {
    const cage = addThing(yard, [x, 0, z], turn);
    const [width, height, depth] = [1.5, 1.05, 1];
    for (const y of [0.05, height]) {
      const plate = createBox(width, 0.1, depth, 0.02);
      addPart(cage, plate, cel(palette.darkPlank), [0, y, 0]);
    }
    for (let bar = 0; bar < 8; bar++) {
      for (const side of [-1, 1]) {
        const rod = createCylinder(0.022, 0.022, height, 6);
        addPart(cage, rod, cel(palette.steel), [
          -width / 2 + 0.08 + bar * 0.19,
          height / 2,
          side * (depth / 2 - 0.05),
        ]);
      }
    }
  }
}

/** The way home: a drain, large enough for everybody. */
function buildFinish(yard: Object3D, halfDepth: number): void {
  const { length } = ratRace;
  const squares = 12;
  const size = (2 * halfDepth + 0.6) / squares;
  for (let square = 0; square < squares * 3; square++) {
    const column = square % 3;
    const row = Math.floor(square / 3);
    const isBright = (column + row) % 2 === 0;
    const tile = createPanel(size, size);
    const place = [
      length + column * size,
      0.013,
      -halfDepth - 0.3 + (row + 0.5) * size,
    ] as const;
    const color = isBright ? palette.bone : palette.ink;
    layDown(addDecal(yard, tile, flat(color), place));
  }
  const gate = addThing(yard, [length + size, 0, 0]);
  for (const side of [-1, 1]) {
    const post = createBox(0.34, 4, 0.34, 0.04);
    const z = side * (halfDepth + 0.55);
    // The one in front would hide who wins.
    if (side < 0) addPart(gate, post, cel(palette.rust), [0, 2, z]);
  }
  const width = 2 * halfDepth + 1.4;
  const beam = createBox(0.3, 0.85, width / 2, 0.04);
  addPart(gate, beam, cel(palette.rust), [0, 3.75, -width / 4]);
  const stripes = createHazardStripes(width / 2 - 0.3, 0.55, 8);
  const banner = createPanel(width / 2 - 0.3, 0.55);
  const front = addDecal(gate, banner, cel("#ffffff", { drawing: stripes }), [
    -0.17,
    3.75,
    -width / 4,
  ]);
  front.rotation.y = -Math.PI / 2;

  const drain = addThing(yard, [length + 15.5, 0, 0]);
  const concrete = cel("#7f938d");
  const pipe = createRing(4, 0.55, 14, 40);
  const mouth = addPart(drain, pipe, concrete, [0, 1.6, 0]);
  mouth.rotation.y = Math.PI / 2;
  const dark = createDisc(4, 36);
  const hole = addDecal(drain, dark, flat("#0f1a20"), [0.1, 1.6, 0]);
  hole.rotation.y = -Math.PI / 2;
  const wall = createBox(1, wallHeight, 24, 0.05);
  addPart(drain, wall, cel("#5f7a76"), [0.75, wallHeight / 2, 4]);
  for (const y of [-1, 1]) {
    const slime = createBox(0.12, 1.1, 0.4, 0.04);
    addPart(drain, slime, cel("#8fb63f"), [-0.45, 5.4 - y * 0.2, y * 1.4]);
  }
}
