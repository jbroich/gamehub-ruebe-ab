import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { createRandom, type Random } from "../shapes/random.ts";
import type { Mover } from "./life.ts";
import { addTinWall, type Putter } from "./stock.ts";

const rusty = [
  "#6b3a26",
  "#7d4a2c",
  "#4f5a5e",
  "#5a6a48",
  "#8a5a2a",
  "#3f4a50",
] as const;

/** Everything that was once worth something. */
export function fillScrapyard(district: Object3D, put: Putter): Mover[] {
  const fence = put([0, 0, 12.5]);
  addTinWall(fence, [13.4, 0, 0], 2.6, 2.7, ["#5a3426", "#4b2c21"]);
  addTinWall(fence, [16.2, 0, 0.02], 2.9, 3.1, ["#3f4d50", "#354144"]);
  addTinWall(fence, [19, 0, 0], 2.6, 2.6, ["#5a3426", "#4b2c21"]);
  addTinWall(fence, [21.7, 0, 0.02], 2.7, 2.9, ["#4a5238", "#3e4530"]);
  addTinWall(fence, [28.8, 0, 0], 4.6, 2.9, ["#5a3426", "#4b2c21"]);
  addHeap(put, [11.3, 0, 13.1], 1.15, 3, 3);
  addHeap(put, [29.3, 0, 15], 1.7, 3.4, 5);
  addHeap(put, [28.2, 0, 20.9], 1.9, 2.5, 7);
  addHeap(put, [11.6, 0, 23], 1.6, 1.7, 11);
  addHeap(put, [24.2, 0, 22.9], 1.8, 2, 13);
  for (const [x, y, z, turn] of [
    [18.6, 0, 21.9, 0.1],
    [19.55, 0, 21.8, -0.12],
    [20.5, 0, 22, 0.05],
    [19.05, 0.76, 21.85, 0.2],
    [20.05, 0.76, 21.95, -0.08],
    [23.9, 0, 20.1, 0.3],
  ] as const) {
    addCube(put, [x, y, z], turn);
  }
  const press: Position = [21.9, 0, 13.65];
  buildPress(put, press);
  return [
    createPressPlate(district, press),
    createSparks(district, [13.2, 0.5, 20.15]),
  ];
}

/** A hill of tin, tires and pipes, always the same one for the same seed. */
function addHeap(
  put: Putter,
  position: Position,
  radius: number,
  height: number,
  seed: number,
): void {
  const heap = put(position);
  const random = createRandom(seed * 101);
  const core = createCone(radius, height * 0.95, 9);
  addPart(heap, core, cel("#4a3226"), [0, height * 0.47, 0]);
  const pieces = Math.round(radius * height * 9);
  for (let piece = 0; piece < pieces; piece++) {
    // More of it below, where there is more room
    const share = (piece / pieces) ** 1.35;
    const angle = piece * 2.4;
    const reach = radius * (1 - share) * random.between(0.85, 1.02);
    const part = addScrap(heap, piece, random);
    part.position.set(
      Math.sin(angle) * reach,
      Math.max(0.16, height * share * 0.95),
      Math.cos(angle) * reach,
    );
    part.rotation.set(
      random.between(-0.6, 0.9),
      angle + random.between(-0.5, 0.5),
      random.between(-0.6, 0.6),
    );
  }
}

function addScrap(heap: Object3D, piece: number, random: Random): Object3D {
  const paint = cel(random.pick(rusty));
  if (piece % 9 === 4) {
    return addPart(heap, createRing(0.26, 0.11, 5, 10), cel("#1f1a24"));
  }
  if (piece % 9 === 7) {
    return addPart(heap, createCylinder(0.07, 0.07, 1, 6), paint);
  }
  const tin = createBlock(
    random.between(0.4, 0.95),
    random.between(0.08, 0.36),
    random.between(0.3, 0.65),
  );
  return addPart(heap, tin, paint);
}

/** This used to be a car. */
function addCube(put: Putter, position: Position, turn: number): void {
  const color = rusty[Math.round(position[0] * 3) % rusty.length] ?? rusty[0];
  const cube = put(position, turn);
  addPart(cube, createBlock(0.86, 0.72, 0.8), cel(color), [0, 0.36, 0]);
  for (const [y, lean] of [
    [0.2, 0.08],
    [0.42, -0.1],
    [0.58, 0.05],
  ] as const) {
    const fold = createPanel(0.8, 0.05);
    addDecal(cube, fold, flat(palette.ink), [0, y, 0.405]).rotation.z = lean;
  }
  addDecal(cube, createDisc(0.07, 8), flat("#a0957c"), [0.24, 0.31, 0.41]);
}

/** The sign of the yard hangs right above it. */
function buildPress(put: Putter, position: Position): void {
  const press = put(position);
  const frame = cel("#96791c");
  const iron = cel(palette.iron);
  addPart(press, createBlock(3.2, 0.36, 1.7), iron, [0, 0.18, 0]);
  for (const x of [-1.45, 1.45]) {
    for (const z of [-0.55, 0.55]) {
      addPart(press, createBlock(0.3, 2.1, 0.34), frame, [x, 1.2, z]);
    }
    addPart(press, createBlock(0.42, 0.3, 1.5), frame, [x, 2.2, 0]);
  }
  addPart(press, createBlock(3.2, 0.3, 0.5), frame, [0, 2.2, -0.5]);
  // The car that is just having a bad day
  addPart(press, createBlock(2.3, 0.4, 1.1), cel("#6b3a26"), [0, 0.58, 0]);
  for (const x of [-0.9, 0.9]) {
    addDecal(press, createDisc(0.1, 8), flat("#a0957c"), [x, 0.6, 0.56]);
  }
  addPart(press, createBlock(0.4, 0.55, 0.12), iron, [1.45, 1.2, 0.78]);
  addDecal(press, createDisc(0.09, 8), flat(palette.red), [1.45, 1.3, 0.845]);
}

/** Wherever somebody welds, see `crowd-places.ts` */
function createSparks(district: Object3D, position: Position): Mover {
  const sparks = addGroup(district, position);
  const random = createRandom(77);
  addDecal(sparks, createBall(0.13, 8, 6), flat("#dff8ff"));
  for (let spark = 0; spark < 16; spark++) {
    const angle = random.between(-0.4, 3.5);
    const reach = random.between(0.2, 0.62);
    const streak = createBlock(random.between(0.1, 0.24), 0.035, 0.02);
    const color = spark % 3 ? palette.lampLight : palette.neonBlue;
    addDecal(sparks, streak, flat(color), [
      Math.cos(angle) * reach,
      Math.sin(angle) * reach,
      random.between(-0.1, 0.25),
    ]).rotation.z = angle;
  }
  return {
    object: sparks,
    move(prop, seconds) {
      // Welds for a while, then has a look at it.
      prop.visible = seconds % 5 < 3.6 && Math.sin(seconds * 37) > -0.7;
      prop.rotation.z = Math.floor(seconds * 14) * 1.3;
      prop.scale.setScalar(0.8 + 0.35 * Math.abs(Math.sin(seconds * 29)));
    },
  };
}

/** Goes down slowly, waits, and comes up again. */
function createPressPlate(district: Object3D, [x, y, z]: Position): Mover {
  const [high, low] = [1.5, 0.95];
  const plate = addThing(district, [x, y + high, z]);
  addPart(plate, createBlock(2.55, 0.2, 1.4), cel("#7d8f94"), [0, 0.1, 0]);
  for (const side of [-0.7, 0.7]) {
    const piston = createCylinder(0.13, 0.13, 0.7, 10);
    addPart(plate, piston, cel(palette.steel), [side, 0.55, 0]);
  }
  return {
    object: plate,
    move(prop, seconds) {
      const share = (seconds / 9) % 1;
      const down = Math.min(1, share / 0.35);
      const up = Math.min(1, Math.max(0, (share - 0.6) / 0.3));
      const depth = down * down * (1 - up);
      // At the lowest point, the car puts up some resistance.
      const isStuck = share > 0.25 && share < 0.55;
      const shaking = isStuck ? 0.012 * Math.sin(seconds * 40) : 0;
      prop.position.y = y + high + (low - high) * depth + shaking;
    },
  };
}
