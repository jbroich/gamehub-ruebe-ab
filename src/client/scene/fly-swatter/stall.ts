import { Group, type Object3D } from "three";
import {
  type Cake,
  findStands,
} from "../../../shared/minigames/fly-swatter.ts";
import {
  addAwning,
  addBulbs,
  addDisplay,
  addHangings,
} from "../district/stock.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { crateHeight, rim, tableY } from "./measures.ts";

const colors = {
  cream: "#fbeed6",
  shade: "#ecd3b4",
  pink: "#e88a8a",
  jam: "#c5352f",
  sponge: "#d9a055",
  darkSponge: "#b87a38",
  cloth: "#2f7f92",
  paleCloth: "#e9dcc0",
} as const;

/** The stall, the cake, and a crate for everybody. Nothing of it moves. */
export function buildStall(stall: Object3D, cake: Cake): void {
  buildTable(stall, cake);
  buildCake(stall, cake);
  for (const { x, z } of findStands(cake.details.figureCount)) {
    addCrate(stall, x, z);
  }
  buildBack(stall, cake);
}

function buildTable(stall: Object3D, { halfWidth, halfDepth }: Cake): void {
  const width = 2 * halfWidth + 9;
  const front = halfDepth + 2.5;
  const back = -halfDepth - 3;
  const middle = (front + back) / 2;
  const planks = 9;
  const deep = (front - back) / planks;
  for (let plank = 0; plank < planks; plank++) {
    const board = createBox(width, 0.2, deep - 0.03, 0.02);
    const color = plank % 2 ? "#9a6432" : "#a86f36";
    addPart(stall, board, cel(color), [
      0,
      tableY - 0.1,
      back + (plank + 0.5) * deep,
    ]);
  }
  // A cloth that has seen many cakes, in stripes from the front to the back.
  const stripes = 17;
  const wide = (2 * halfWidth + 4.6) / stripes;
  for (let stripe = 0; stripe < stripes; stripe++) {
    const color = stripe % 2 ? colors.cloth : colors.paleCloth;
    const x = (stripe - (stripes - 1) / 2) * wide;
    const cloth = createPanel(wide, front - back - 0.7);
    layDown(addDecal(stall, cloth, flat(color), [x, tableY + 0.008, middle]));
    const fall = createBlock(wide, 1.1, 0.06);
    addPart(stall, fall, cel(color), [x, tableY - 0.55, front + 0.03]);
  }
  // The market behind and below, where it is already evening.
  layDown(
    addPart(stall, createPanel(70, 50), cel("#4b5f62"), [0, tableY - 3, -8]),
  );
}

function buildCake(stall: Object3D, { halfWidth, halfDepth }: Cake): void {
  const { between } = createRandom(23);
  const [wide, deep] = [halfWidth + rim, halfDepth + rim];
  const flatness = deep / wide;
  const cake = addThing(stall);
  const layer = (
    grow: number,
    from: number,
    to: number,
    color: string,
    corners = 72,
  ) => {
    const reach = wide + grow;
    const shape = createCylinder(reach, reach, to - from, corners);
    const part = addPart(cake, shape, cel(color), [0, (from + to) / 2, 0]);
    part.scale.z = flatness;
    return part;
  };
  layer(0.75, tableY, tableY + 0.1, "#9fb6b8");
  layer(0.62, tableY + 0.1, tableY + 0.17, "#c9dcdc");
  layer(0, tableY + 0.17, -1.02, colors.sponge);
  layer(0.03, -1.02, -0.88, colors.jam);
  layer(0, -0.88, -0.5, colors.darkSponge);
  layer(0.03, -0.5, -0.4, colors.cream);
  layer(0.05, -0.32, 0, colors.cream).strokes = 0.35;
  layer(0.02, -0.42, -0.3, colors.pink);
  // Icing that ran down before anybody could stop it.
  const drops = 46;
  for (let drop = 0; drop < drops; drop++) {
    const angle = (drop / drops) * 2 * Math.PI;
    const long = between(0.2, 0.62);
    const icing = createCylinder(0.17, 0.15, long, 10);
    const [x, z] = [Math.cos(angle) * wide, Math.sin(angle) * deep];
    addPart(cake, icing, cel(colors.pink), [x, -0.3 - long / 2, z]);
    addPart(cake, createBall(0.16, 10, 6), cel(colors.pink), [
      x,
      -0.3 - long,
      z,
    ]);
  }
  // A crown of cream around the edge, with a cherry on every other one.
  const dollops = halfWidth > 6 ? 40 : 32;
  for (let dollop = 0; dollop < dollops; dollop++) {
    const angle = ((dollop + 0.5) / dollops) * 2 * Math.PI;
    const place = [
      Math.cos(angle) * (wide - 0.12),
      0,
      Math.sin(angle) * (deep - 0.12),
    ] as const;
    const heap = addThing(stall, place, angle);
    const cream = cel(colors.cream);
    const [low, high] = [createBall(0.3, 14, 8), createBall(0.21, 12, 8)];
    addPart(heap, low, cream, [0, 0.08, 0]).scale.y = 0.7;
    addPart(heap, high, cream, [0, 0.26, 0]).scale.y = 0.75;
    if (dollop % 2) {
      addPart(heap, createCone(0.12, 0.2, 10), cream, [0, 0.46, 0]);
      continue;
    }
    addPart(heap, createBall(0.17, 14, 10), cel(palette.red), [0, 0.5, 0]);
    addDecal(
      heap,
      createBall(0.045, 8, 6),
      flat("#ffd9cf"),
      [-0.06, 0.6, 0.11],
    );
    const stem = createCylinder(0.018, 0.018, 0.26, 6);
    const part = addPart(heap, stem, cel(palette.darkLeaf), [0.05, 0.74, 0]);
    part.rotation.z = -0.4;
  }
  // The knife left soft waves on top, flat enough to see every fly.
  for (const share of [0.3, 0.55, 0.8]) {
    const wave = createRing(share * wide, 0.05, 4, 64);
    const ring = layDown(
      addDecal(stall, wave, flat(colors.shade), [0, 0.002, 0]),
    );
    ring.scale.set(1, flatness, 0.02);
  }
  for (let crumb = 0; crumb < 34; crumb++) {
    const angle = between(0, 2 * Math.PI);
    const reach = Math.sqrt(between(0, 0.8));
    const color = crumb % 3 ? colors.pink : palette.leaf;
    const sugar = createPanel(0.14, 0.04);
    const part = layDown(
      addDecal(stall, sugar, flat(color), [
        Math.cos(angle) * reach * wide,
        0.006,
        Math.sin(angle) * reach * deep,
      ]),
    );
    part.rotation.z = between(0, Math.PI);
  }
}

function addCrate(stall: Object3D, x: number, z: number): void {
  const crate = addThing(stall, [x, tableY, z], Math.atan2(-x, -z));
  const size = 1.24;
  const inside = createBlock(size * 0.94, crateHeight - 0.04, size * 0.94);
  addPart(crate, inside, cel(palette.oldWood), [0, crateHeight / 2, 0]);
  for (const side of [-1, 1]) {
    for (const row of [0.28, 0.74]) {
      const y = row * crateHeight;
      const long = createBlock(size, crateHeight * 0.36, 0.06);
      addPart(crate, long, cel(palette.plank), [0, y, side * (size / 2)]);
      const short = createBlock(0.06, crateHeight * 0.36, size);
      addPart(crate, short, cel("#b37c40"), [side * (size / 2), y, 0]);
    }
  }
  for (let board = 0; board < 4; board++) {
    const lid = createBlock(size, 0.05, size * 0.23);
    addPart(crate, lid, cel(palette.palePlank), [
      0,
      crateHeight - 0.025,
      (board - 1.5) * size * 0.25,
    ]);
  }
}

/** Whatever else is for sale, below an awning and a string of bulbs. */
function buildBack(stall: Object3D, { halfWidth, halfDepth }: Cake): void {
  const z = -halfDepth - 3.1;
  const width = 2 * halfWidth + 7;
  const wall = addThing(stall, [0, tableY - 1.2, z - 1.5]);
  for (let board = 0; board < 7; board++) {
    const plank = createBox(width + 5, 0.9, 0.2, 0.02);
    const color = board % 2 ? "#5b3d2a" : "#64442f";
    addPart(wall, plank, cel(color), [0, 0.5 + board * 0.92, 0]);
  }
  const shelf = createBox(width, 0.16, 1.4, 0.03);
  addPart(stall, shelf, cel("#7d5226"), [0, tableY + 0.4, z - 0.6]);
  const wares = [
    "TOMATO",
    "CARROT",
    "MELON",
    "CABBAGE",
    "ONION",
    "FISH",
    "POTATO",
    "TOMATO",
  ] as const;
  wares.forEach((ware, index) => {
    const goods = new Group();
    goods.scale.setScalar(1.55);
    const x = ((index + 0.5) / wares.length - 0.5) * width;
    goods.position.set(x, tableY + 0.5, z - 0.5);
    stall.add(goods);
    addDisplay(goods, [0, 0.1, 0], ware, width / wares.length / 1.75);
  });
  const roof = new Group();
  roof.position.set(0, 3.3, z - 1.3);
  roof.scale.setScalar(1.5);
  stall.add(roof);
  const cloth = [palette.red, palette.bone] as const;
  addAwning(roof, [0, 0, 0], cloth, (width + 3) / 1.5, 1.2, 0.4);
  const rail = new Group();
  rail.position.set(0, 2.2, z - 0.9);
  rail.scale.setScalar(1.7);
  stall.add(rail);
  const half = width / 1.7 / 2;
  addHangings(rail, [-half, 0, 0], 2 * half, [
    "SAUSAGE",
    "GARLIC",
    "LANTERN",
    "HAM",
    "FISH",
    "PAN",
    "LANTERN",
    "SAUSAGE",
    "GARLIC",
    "FISH",
    "LANTERN",
    "HAM",
    "PAN",
  ]);
  addSign(stall, halfWidth, halfDepth);
  const bulbs = halfWidth + 3.4;
  addBulbs(stall, [-bulbs, 2.9, z + 0.9], [bulbs, 2.9, z + 0.9], 0.35, 15);
}

/** What it costs, on a card that nobody can read from here. */
function addSign(stall: Object3D, halfWidth: number, halfDepth: number): void {
  const sign = addThing(
    stall,
    [halfWidth + 2.7, tableY, halfDepth + 0.6],
    -0.35,
  );
  addPart(sign, createBox(1.5, 1, 0.08, 0.03), cel("#24313a"), [0, 0.62, 0]);
  const frame: FlatPoint[] = [
    [-0.5, -0.05],
    [0.5, -0.05],
    [0.44, 0.24],
    [-0.44, 0.24],
  ];
  addDecal(sign, createCutout(frame), flat(palette.bone), [0, 0.62, 0.05]);
  for (const x of [-0.36, -0.12, 0.12, 0.36]) {
    addDecal(sign, createDisc(0.07, 12), flat(palette.red), [x, 0.93, 0.05]);
  }
  for (const [y, long] of [
    [0.42, 0.9],
    [0.3, 0.6],
  ] as const) {
    addDecal(sign, createPanel(long, 0.05), flat("#8fa3a8"), [0, y, 0.05]);
  }
}
