import { type Object3D, Vector3 } from "three";
import { arena, joints } from "../../../shared/minigames/pipe-burst.ts";
import { addCrate } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { addHangingLamp, addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { measureStencil, writeStencil } from "../shapes/stencil.ts";
import {
  findDrain,
  gutter,
  rail,
  tank,
  teamColors,
  wallZ,
} from "./measures.ts";

const copper = "#c8702e";
const oldCopper = "#7f8f6a";
const channel = "#1c2b33";

/** Below the market, where all of its water comes together. */
export function buildCellar(cellar: Object3D): void {
  addWalls(cellar);
  addFloor(cellar);
  addRail(cellar);
  joints.forEach((_, pipe) => {
    for (const side of [-1, 1] as const) addDrain(cellar, pipe, side);
  });
  addGutter(cellar);
  addTank(cellar, 0);
  addTank(cellar, 1);
  addWallPipes(cellar);
  addSign(cellar, [1.1, 3.2, wallZ + 0.12]);
  for (const side of [-1, 1]) addHangingLamp(cellar, [side * 3.6, 4.5, -3], 0);
  addCrate(cellar, [-9.4, 0, 0.4], 1.2, 0.3);
  addStandingBarrel(cellar, [9.3, 0, 0.3]);
}

function addWalls(cellar: Object3D): void {
  addPart(cellar, createPanel(60, 20), cel("#4f7f7a"), [0, 6, wallZ]);
  const random = createRandom(21);
  const [columnCount, rowCount] = [30, 6];
  // Only a few tiles have a color of their own. The rest is grout.
  for (let row = 0; row < rowCount; row++) {
    const line = createPanel(30, 0.03);
    addDecal(cellar, line, cel("#3b625f"), [0, row * 0.72, wallZ + 0.01]);
    for (let column = 0; column < columnCount; column++) {
      const x = (column - columnCount / 2 + (row % 2) / 2) * 0.86;
      const joint = createPanel(0.03, 0.72);
      const y = row * 0.72 + 0.36;
      addDecal(cellar, joint, cel("#3b625f"), [x, y, wallZ + 0.01]);
      if (random.between(0, 1) > 0.2) continue;
      const color = random.pick(["#5f928b", "#456f6b", "#6fa096"]);
      const tile = createPanel(0.8, 0.66);
      addDecal(cellar, tile, cel(color), [x + 0.43, y, wallZ + 0.008]);
    }
  }
  addPart(cellar, createBox(60, 0.34, 0.2, 0.04), cel("#2f4a4c"), [
    0,
    0.17,
    wallZ + 0.1,
  ]);
}

function addFloor(cellar: Object3D): void {
  layDown(addPart(cellar, createPanel(60, 40), cel("#6d7a72"), [0, 0, 8]));
  const size = 1.3;
  for (let row = 0; row < 6; row++) {
    for (let column = 0; column < 14; column++) {
      if ((row + column) % 2) continue;
      const slab = createPanel(size - 0.03, size - 0.03);
      const x = (column - 6.5) * size;
      layDown(
        addDecal(cellar, slab, cel("#7b897f"), [x, 0.004, -3 + row * size]),
      );
    }
  }
  const { center, halfDepth } = arena;
  const curb = createBox(2 * arena.halfWidth + 1, 0.16, 0.24, 0.04);
  addPart(cellar, curb, cel(palette.acid), [
    0,
    0.08,
    center.z + halfDepth + 0.22,
  ]);
}

/** The spout hangs from it and travels from pipe to pipe. */
function addRail(cellar: Object3D): void {
  const frame = addThing(cellar);
  const halfLength = (joints[2]?.x ?? 0) + 1.1;
  const iron = cel(palette.iron);
  addPart(frame, createBox(2 * halfLength, 0.2, 0.2, 0.03), iron, [
    0,
    rail.y,
    rail.z,
  ]);
  for (const x of [-halfLength + 0.2, -1.85, 1.85, halfLength - 0.2]) {
    const depth = rail.z - wallZ;
    addPart(frame, createBox(0.14, 0.14, depth, 0.03), iron, [
      x,
      rail.y + 0.12,
      rail.z - depth / 2,
    ]);
  }
}

const arrow: readonly FlatPoint[] = [
  [0.29, 0],
  [0.02, 0.24],
  [0.02, 0.09],
  [-0.28, 0.09],
  [-0.28, -0.09],
  [0.02, -0.09],
  [0.02, -0.24],
];

/** A hole with a rim. In front of it, an arrow says whose it is. */
function addDrain(cellar: Object3D, pipe: number, side: -1 | 1): void {
  const { x, z } = findDrain(pipe, side);
  const colors = teamColors[side < 0 ? 0 : 1];
  const drain = addThing(cellar, [x, 0, z]);
  layDown(addDecal(drain, createDisc(0.34, 28), cel(channel), [0, 0.012, 0]));
  const rim = createRing(0.34, 0.06, 8, 28);
  layDown(addPart(drain, rim, cel(colors.body), [0, 0.03, 0]));
  const run = createPanel(gutter.width, gutter.z - z);
  layDown(addDecal(cellar, run, cel(channel), [x, 0.008, (z + gutter.z) / 2]));
  const plate = addThing(cellar, [x, 0, gutter.z + 0.78]);
  layDown(
    addDecal(plate, createDisc(0.41, 30), cel(palette.ink), [0, 0.01, 0]),
  );
  layDown(
    addDecal(plate, createDisc(0.36, 30), cel(colors.body), [0, 0.014, 0]),
  );
  const tip = layDown(
    addDecal(plate, createCutout(arrow), cel(colors.sign), [0, 0.018, 0]),
  );
  if (side < 0) tip.rotation.z = Math.PI;
}

/** The way from the drains to the tanks, without its water. */
function addGutter(cellar: Object3D): void {
  const { z, sideX, endZ, width } = gutter;
  const lay = (length: number, depth: number, place: Position) => {
    const edge = createPanel(length + 0.16, depth + 0.16);
    layDown(
      addDecal(cellar, edge, cel("#46534f"), [place[0], 0.006, place[2]]),
    );
    const ground = createPanel(length, depth);
    layDown(addDecal(cellar, ground, cel(channel), place));
  };
  lay(2 * sideX + width, width, [0, 0.01, z]);
  for (const side of [-1, 1]) {
    lay(width, z - endZ, [side * sideX, 0.01, (z + endZ) / 2]);
  }
}

/** Open in front, so that everybody sees how much is left. */
function addTank(cellar: Object3D, team: 0 | 1): void {
  const side = team === 0 ? -1 : 1;
  const { body, sign } = teamColors[team];
  const { width, depth, fromY, toY } = tank;
  const thing = addThing(cellar, [side * tank.x, 0, tank.z]);
  const paint = cel(body);
  const [height, middleY] = [toY - fromY, (toY + fromY) / 2];
  const inside = createBox(width - 0.1, height, depth - 0.14, 0.02);
  addPart(thing, inside, cel("#24434c"), [0, middleY, -0.05]);
  addPart(thing, createBox(width + 0.16, fromY, depth + 0.16, 0.03), paint, [
    0,
    fromY / 2,
    0,
  ]);
  for (const y of [toY, toY + 0.12]) {
    const ring = createBox(width + 0.14, 0.13, depth + 0.14, 0.03);
    addPart(thing, ring, paint, [0, y + 0.05, 0]);
  }
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    addPart(thing, createBox(0.13, height, 0.13, 0.03), paint, [
      (x * width) / 2,
      middleY,
      (z * depth) / 2,
    ]);
  }
  // A quarter each.
  for (const quarter of [1, 2, 3]) {
    const y = fromY + (height * quarter) / 4;
    const mark = createBox(quarter === 2 ? 0.42 : 0.26, 0.06, 0.05, 0.01);
    addPart(thing, mark, paint, [(-side * width) / 2 + side * 0.14, y, 0.53]);
  }
  const plate = addThing(thing, [side * 0.12, toY + 0.52, 0.1]);
  addPart(plate, createBox(0.86, 0.62, 0.1, 0.03), paint);
  const pointer = createCutout(arrow);
  const tip = addDecal(plate, pointer, cel(sign), [0, 0, 0.056]);
  tip.scale.setScalar(1.15);
  if (side < 0) tip.rotation.z = Math.PI;

  // Comes out of the gutter, climbs up the front edge and bends over the rim.
  const x = side * (tank.x - width / 2 + 0.02);
  const front = tank.z + depth / 2 + 0.12;
  const riser = createTube(
    [
      new Vector3(x, 0, front + 0.06),
      new Vector3(x, 1.3, front + 0.04),
      new Vector3(x, toY + 0.2, front),
      new Vector3(x + side * 0.14, toY + 0.5, front - 0.1),
      new Vector3(x + side * 0.3, toY + 0.2, front - 0.2),
    ],
    { radius: 0.12, segments: 40, sides: 14 },
  );
  addPart(cellar, riser, cel(copper));
}

/** Nobody knows anymore what they are for, so nobody dares to touch them. */
function addWallPipes(cellar: Object3D): void {
  const z = wallZ + 0.24;
  const run = (points: readonly Position[], radius: number, color: string) => {
    const line = addThing(cellar);
    points.forEach((to, index) => {
      const from = points[index - 1];
      if (index > 0)
        addPart(line, createBall(radius * 1.2, 14, 10), cel(color), to);
      if (!from) return;
      addRod(
        line,
        new Vector3(...from),
        new Vector3(...to),
        radius,
        cel(color),
      );
    });
  };
  run(
    [
      [-12, 1.7, z],
      [-5.8, 1.7, z],
      [-5.8, 3.9, z],
      [-5.8, 6, z],
    ],
    0.13,
    oldCopper,
  );
  run(
    [
      [12, 1.2, z],
      [5.9, 1.2, z],
      [5.9, 2.2, z],
      [4.9, 2.2, z],
      [4.9, 6, z],
    ],
    0.13,
    copper,
  );
  run(
    [
      [-1.85, 0, z],
      [-1.85, 1.15, z],
      [1.85, 1.15, z],
      [1.85, 0, z],
    ],
    0.1,
    oldCopper,
  );
  for (const [x, y] of [
    [-5.8, 2.3],
    [1.85, 1.15],
  ] as const) {
    const wheel = addThing(cellar, [x, y, z + 0.24]);
    addPart(wheel, createRing(0.27, 0.05, 8), cel(palette.red));
    for (const turn of [0, Math.PI / 2]) {
      const spoke = createBox(0.5, 0.06, 0.05, 0.02);
      addPart(wheel, spoke, cel(palette.red)).rotation.z = turn;
    }
  }
  for (const [x, y, turn] of [
    [-1.85, 1.5, 2.4],
    [0, 1.5, -0.9],
    [4.9, 1.6, -2.2],
  ] as const) {
    const gauge = addThing(cellar, [x, y, z + 0.05]);
    const barrel = createCylinder(0.27, 0.27, 0.14, 26);
    addPart(gauge, barrel, cel(palette.ink)).rotation.x = Math.PI / 2;
    addDecal(gauge, createDisc(0.21, 26), cel(palette.bone), [0, 0, 0.076]);
    const needle = addDecal(
      gauge,
      createCutout([
        [-0.03, -0.05],
        [0.03, -0.05],
        [0, 0.19],
      ]),
      flat(palette.red),
      [0, 0, 0.08],
    );
    needle.rotation.z = turn;
  }
}

function addSign(cellar: Object3D, position: Position): void {
  const [text, height] = ["WASSER MARSCH!", 62];
  const width = Math.round(measureStencil(text, height)) + 90;
  const drawing: Drawing = {
    width,
    height: 120,
    draw(context) {
      context.fillStyle = palette.navy;
      context.fillRect(0, 0, width, 120);
      context.strokeStyle = palette.bone;
      context.lineWidth = 6;
      context.strokeRect(9, 9, width - 18, 102);
      const place = { x: width / 2, y: 29, height, weight: 0.21 };
      writeStencil(context, text, place);
    },
  };
  const size = [(width / 120) * 0.62, 0.62] as const;
  const sign = addThing(cellar, position);
  addPart(
    sign,
    createBox(size[0] + 0.08, size[1] + 0.08, 0.08, 0.02),
    cel(palette.ink),
  );
  addDecal(
    sign,
    createPanel(...size),
    cel("#ffffff", { drawing }),
    [0, 0, 0.046],
  );
}
