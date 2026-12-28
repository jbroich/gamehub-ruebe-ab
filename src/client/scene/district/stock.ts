import { type Object3D, QuadraticBezierCurve3, TubeGeometry } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  type Position,
  toVector,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCylinder,
  createDisc,
  createPanel,
} from "../shapes/geometries.ts";

/**
 * Large things that fill the areas. They come in darker and duller colors than
 * the pads, and in as few triangles as possible.
 */

/** Finds a place for a large thing. Gives every neighbor another outline. */
export type Putter = (position: Position, turn?: number) => Object3D;

/**
 * There are not enough numbers for every stall, see `Baker`. So a few heaps
 * take turns, and no two neighbors belong to the same one.
 */
export function createPutter(district: Object3D, count: number): Putter {
  const heaps = Array.from({ length: count }, () => addThing(district));
  let next = 0;
  return (position, turn = 0) => {
    const heap = heaps[next % count];
    if (!heap) throw new Error("There is nothing to put it into");
    next++;
    const place = addGroup(heap, position);
    place.rotation.y = turn;
    return place;
  };
}

export type Ware =
  "CABBAGE" | "CARROT" | "TOMATO" | "FISH" | "POTATO" | "MELON" | "ONION";

const wares: Record<
  Ware,
  { color: string; other: string; radius: number; stretch: number }
> = {
  CABBAGE: { color: "#6f9440", other: "#54762f", radius: 0.17, stretch: 1 },
  CARROT: { color: "#c96a1e", other: "#a8551a", radius: 0.1, stretch: 2.2 },
  TOMATO: { color: "#b23424", other: "#8f2a20", radius: 0.14, stretch: 1 },
  FISH: { color: "#7fa3ad", other: "#5f8490", radius: 0.12, stretch: 2.2 },
  POTATO: { color: "#a07a48", other: "#805f38", radius: 0.13, stretch: 1.25 },
  MELON: { color: "#3f6b3a", other: "#557f45", radius: 0.21, stretch: 1.2 },
  ONION: { color: "#8a4a72", other: "#a86a3a", radius: 0.14, stretch: 1 },
};

/** A crate that leans towards the customers, full to the brim. */
export function addDisplay(
  parent: Object3D,
  position: Position,
  ware: Ware,
  width = 0.62,
  lean = 0.38,
): void {
  const crate = addGroup(parent, position);
  crate.rotation.x = lean;
  const depth = 0.56;
  const box = createBlock(width, 0.2, depth);
  addPart(crate, box, cel(palette.oldWood), [0, 0.1, 0]);
  const rim = createBlock(width + 0.04, 0.1, 0.05);
  addPart(crate, rim, cel(palette.darkPlank), [0, 0.19, depth / 2]);
  const { color, other, radius, stretch } = wares[ware];
  const columns = Math.max(2, Math.floor(width / (radius * 1.9 * stretch)));
  const rows = Math.max(2, Math.floor(depth / (radius * 1.9)));
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const ball = createBall(radius, 7, 4);
      const paint = cel((row + column) % 3 ? color : other);
      const fruit = addPart(crate, ball, paint, [
        ((column + 0.5) / columns - 0.5) * (width - 0.06),
        0.22 + ((row * 2 + column) % 3) * 0.02,
        ((row + 0.5) / rows - 0.5) * depth,
      ]);
      fruit.scale.x = stretch;
      fruit.castShadow = false;
    }
  }
}

/** Stripes that hang over a stall or a gate, given by the middle of the back. */
export function addAwning(
  parent: Object3D,
  [x, y, z]: Position,
  [color, other]: readonly [string, string],
  width: number,
  depth: number,
  slope = 0.32,
): void {
  const awning = addGroup(parent, [x, y, z]);
  awning.rotation.x = slope;
  const count = Math.round(width / 0.36);
  const step = width / count;
  for (let stripe = 0; stripe < count; stripe++) {
    const paint = cel(stripe % 2 ? other : color);
    const place = (stripe + 0.5) * step - width / 2;
    const cloth = createBlock(step, 0.06, depth);
    addPart(awning, cloth, paint, [place, 0, depth / 2]);
    // Hardly any of them is still in one piece.
    if ((stripe * 5 + Math.round(Math.abs(x))) % 7 === 0) continue;
    const fringe = createBlock(step, 0.22, 0.04);
    addPart(awning, fringe, paint, [place, -0.1, depth]);
  }
}

export type Hanging = "SAUSAGE" | "GARLIC" | "FISH" | "HAM" | "LANTERN" | "PAN";

/** What hangs from a rail or below an awning, one next to the other. */
export function addHangings(
  parent: Object3D,
  from: Position,
  length: number,
  list: readonly Hanging[],
): void {
  list.forEach((hanging, index) => {
    const x = from[0] + ((index + 0.5) / list.length) * length;
    const goods = addGroup(parent, [x, from[1], from[2]]);
    addHanging[hanging](goods);
  });
}

const string = cel(palette.ink);
const steel = cel(palette.steel);

const addHanging: Record<Hanging, (goods: Object3D) => void> = {
  SAUSAGE(goods) {
    for (const [link, side] of [-1, 1, -1].entries()) {
      const sausage = createCylinder(0.05, 0.05, 0.2, 6);
      const part = addPart(goods, sausage, cel("#8a3a2a"), [
        side * 0.03,
        -0.12 - link * 0.17,
        0,
      ]);
      part.rotation.z = side * 0.4;
    }
  },
  GARLIC(goods) {
    addPart(goods, createBlock(0.02, 0.5, 0.02), string, [0, -0.25, 0]);
    for (const [bulb, side] of [-1, 1, -1, 1].entries()) {
      const garlic = createBall(0.08, 6, 4);
      addPart(goods, garlic, cel("#b9b094"), [
        side * 0.05,
        -0.16 - bulb * 0.11,
        0.02,
      ]);
    }
  },
  FISH(goods) {
    addPart(goods, createBlock(0.02, 0.14, 0.02), string, [0, -0.07, 0]);
    const body = createBall(0.13, 8, 6);
    const fish = addPart(goods, body, cel("#7fa3ad"), [0, -0.42, 0]);
    fish.scale.set(0.8, 2.2, 0.45);
    const tail = createCone(0.12, 0.18, 4);
    addPart(goods, tail, cel("#5f8490"), [0, -0.16, 0]).scale.z = 0.4;
  },
  HAM(goods) {
    addPart(goods, createBlock(0.03, 0.24, 0.03), steel, [0, -0.12, 0]);
    const meat = createBall(0.24, 9, 7);
    const ham = addPart(goods, meat, cel("#94402f"), [0, -0.62, 0]);
    ham.scale.set(0.85, 1.5, 0.7);
    const bone = createCylinder(0.05, 0.07, 0.2, 6);
    addPart(goods, bone, cel(palette.bone), [0, -0.24, 0]);
    addDecal(goods, createDisc(0.1, 8), flat("#c97a62"), [0.02, -0.66, 0.175]);
  },
  LANTERN(goods) {
    addPart(goods, createBlock(0.02, 0.1, 0.02), string, [0, -0.05, 0]);
    const paper = createCylinder(0.13, 0.13, 0.26, 8);
    addPart(goods, paper, flat("#f2a93a"), [0, -0.24, 0]).castShadow = false;
    for (const y of [-0.1, -0.38]) {
      addPart(goods, createCylinder(0.09, 0.09, 0.04, 8), string, [0, y, 0]);
    }
  },
  PAN(goods) {
    const iron = cel(palette.iron);
    const pan = createCylinder(0.15, 0.15, 0.05, 10);
    addPart(goods, pan, iron, [0, -0.42, 0]).rotation.x = Math.PI / 2;
    addPart(goods, createBlock(0.04, 0.3, 0.03), iron, [0, -0.15, 0]);
  },
};

/** A stall with a counter, whoever sells stands behind it on a box. */
export function addBooth(
  put: Putter,
  position: Position,
  turn: number,
  {
    width,
    colors,
    displays,
    hangings,
  }: {
    width: number;
    colors: readonly [string, string];
    displays: readonly Ware[];
    hangings: readonly Hanging[];
  },
): void {
  const booth = put(position, turn);
  const board = cel("#6b4a2c");
  addPart(booth, createBlock(width, 0.62, 0.7), cel("#4f3826"), [0, 0.31, 0]);
  for (const y of [0.16, 0.42]) {
    const plank = createBlock(width + 0.04, 0.2, 0.05);
    addPart(booth, plank, board, [0, y, 0.36]);
  }
  const step = width / displays.length;
  displays.forEach((ware, index) => {
    const x = (index + 0.5) * step - width / 2;
    addDisplay(booth, [x, 0.66, 0.02], ware, step - 0.06);
  });
  for (const side of [-1, 1]) {
    const x = side * (width / 2 + 0.02);
    const post = cel(palette.iron);
    addPart(booth, createBlock(0.07, 2.08, 0.07), post, [x, 1.04, 0.38]);
    addPart(booth, createBlock(0.07, 2.24, 0.07), post, [x, 1.12, -0.85]);
  }
  addAwning(booth, [0, 2.26, -0.92], colors, width + 0.3, 1.5, 0.12);
  addHangings(booth, [-width / 2, 2.08, 0.4], width, hangings);
}

/** Two wheels, two handles, and more on it than it can carry. */
export function addHandCart(
  put: Putter,
  position: Position,
  turn: number,
  ware: Ware | "SACKS" | "ICE",
): void {
  const cart = put(position, turn);
  const plank = cel("#7a5530");
  addPart(cart, createBlock(1.3, 0.1, 0.8), plank, [0, 0.42, 0]);
  for (const z of [-0.4, 0.4]) {
    addPart(cart, createBlock(1.3, 0.2, 0.05), plank, [0, 0.55, z]);
    const handle = createBlock(0.9, 0.05, 0.05);
    addPart(cart, handle, cel(palette.iron), [1, 0.5, z * 0.8]).rotation.z =
      0.12;
    const wheel = createCylinder(0.34, 0.34, 0.08, 12);
    addPart(cart, wheel, cel(palette.rubber), [
      -0.2,
      0.34,
      z * 1.2,
    ]).rotation.x = Math.PI / 2;
    const hub = createDisc(0.16, 8);
    addDecal(cart, hub, cel(palette.slate), [-0.2, 0.34, z * 1.2 + 0.045]);
  }
  addPart(cart, createBlock(0.06, 0.4, 0.6), plank, [0.55, 0.2, 0]);
  if (ware === "SACKS") {
    for (const [x, y] of [
      [-0.34, 0.66],
      [0.32, 0.64],
      [0, 0.94],
    ] as const) {
      const sack = createBall(0.36, 9, 6);
      const part = addPart(cart, sack, cel("#94794a"), [x, y, 0]);
      part.scale.set(1, 0.56, 1);
    }
  } else if (ware === "ICE") {
    for (const [x, y] of [
      [-0.32, 0.68],
      [0.32, 0.68],
      [-0.05, 1.08],
    ] as const) {
      const ice = createBlock(0.58, 0.4, 0.6);
      addPart(cart, ice, cel("#a5d5df"), [x, y, 0]);
    }
  } else {
    addDisplay(cart, [0, 0.46, 0], ware, 1.2, 0);
    addDisplay(cart, [0, 0.62, 0], ware, 0.8, 0);
  }
}

/** Goods on a pallet, layer by layer. */
export function addPalletLoad(
  put: Putter,
  position: Position,
  turn: number,
  layers: number,
  colors: readonly [string, string],
  top?: Ware,
): void {
  const load = put(position, turn);
  addPart(load, createBlock(1.3, 0.14, 1), cel(palette.oldWood), [0, 0.07, 0]);
  for (let layer = 0; layer < layers; layer++) {
    const depth = layer % 2 ? 0.84 : 0.92;
    const y = 0.34 + layer * 0.4;
    for (const side of [0, 1]) {
      const x = side ? 0.31 : -0.31;
      const paint = cel(colors[(layer + side) % 2] ?? colors[0]);
      addPart(load, createBlock(0.6, 0.38, depth), paint, [x, y, 0]);
      const label = createPanel(0.24, 0.14);
      const place: Position = [x + 0.06, y + 0.03, depth / 2 + 0.005];
      addDecal(load, label, cel("#b3a88c"), place);
    }
  }
  if (top) addDisplay(load, [0, 0.14 + layers * 0.4, 0], top, 1.05, 0.12);
}

/** Bulbs on a cable that sags between two points. */
export function addBulbs(
  parent: Object3D,
  from: Position,
  to: Position,
  sag: number,
  count: number,
): void {
  const [start, end] = [toVector(from), toVector(to)];
  const middle = start.clone().lerp(end, 0.5);
  middle.y -= sag * 2;
  const cable = new QuadraticBezierCurve3(start, middle, end);
  addDecal(parent, new TubeGeometry(cable, 16, 0.02, 3), flat(palette.ink));
  for (let bulb = 0; bulb < count; bulb++) {
    const { x, y, z } = cable.getPoint((bulb + 0.5) / count);
    const color = bulb % 3 ? palette.lampLight : palette.fire;
    const light = createBall(0.1, 6, 4);
    addDecal(parent, light, flat(color), [x, y - 0.1, z]);
  }
}

/** Bent tin from somewhere else, given by the middle of its foot. */
export function addTinWall(
  parent: Object3D,
  position: Position,
  width: number,
  height: number,
  colors: readonly [string, string],
): void {
  const wall = addGroup(parent, position);
  const count = Math.max(2, Math.round(width / 0.42));
  const step = width / count;
  for (let sheet = 0; sheet < count; sheet++) {
    const x = (sheet + 0.5) * step - width / 2;
    const isRib = sheet % 2 === 0;
    const tin = createBlock(step, height - (isRib ? 0 : 0.06), 0.1);
    const paint = cel(colors[sheet % 2] ?? colors[0]);
    addPart(wall, tin, paint, [x, height / 2, isRib ? 0.05 : 0]);
  }
}
