import { type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { createRandom, type Random } from "../shapes/random.ts";

const center = { x: -18, z: 13.9 };

export function buildGreenhouse(district: Object3D): void {
  buildGlassHouse(district);
  const random = createRandom(23);
  for (let plant = 0; plant < 9; plant++) {
    // Only every third plant bears a tomato.
    addPlant(district, center.x - 4 + plant, random, plant % 3 === 0);
  }
  addPumpkin(district, -25.2, 18.9, 1.5);
  addPumpkin(district, -23.6, 19.5, 0.9);
  addPumpkin(district, -12.1, 19.6, 1.1);
  addPumpkin(district, -15.3, 19.5, 0.8);
  buildCompostHeap(district);
  buildWaterTank(district);
}

function buildGlassHouse(district: Object3D): void {
  const house = addThing(district, [center.x, 0, center.z]);
  const frame = cel("#d9e6d0");
  const eaves = { height: 1.75, back: -1.1, front: 1.2 };
  const ridge = { height: 2.55, z: 0.05 };
  const frameCount = 6;
  for (let position = 0; position < frameCount; position++) {
    const x = -4.4 + position * 1.76;
    for (const z of [eaves.back, eaves.front]) {
      addPart(house, createBox(0.1, 1.75, 0.1, 0.02), frame, [x, 0.87, z]);
    }
    for (const z of [eaves.back, eaves.front]) {
      const top = new Vector3(x, ridge.height, ridge.z);
      addRod(house, new Vector3(x, eaves.height, z), top, 0.05, frame);
    }
    if (position === frameCount - 1) continue;
    addPane(house, 1.7, [x + 0.88, 0.87, eaves.back], 0);
    addPane(house, 1.4, [x + 0.88, 2.15, -0.52], -0.96);
  }
  for (const [y, z] of [
    [eaves.height, eaves.back],
    [eaves.height, eaves.front],
    [ridge.height, ridge.z],
  ] as const) {
    addPart(house, createBox(8.95, 0.1, 0.1, 0.02), frame, [0, y, z]);
  }
}

function addPane(
  house: Object3D,
  height: number,
  position: Position,
  slope: number,
): void {
  const glass = flat("#c8f0c0", { opacity: 0.2 });
  const pane = addDecal(house, createPanel(1.66, height), glass, position);
  pane.rotation.x = slope;
}

function addPlant(
  district: Object3D,
  x: number,
  random: Random,
  hasTomato: boolean,
): void {
  const plant = addThing(district, [x, 0, 13.15]);
  const flowerpot = createCylinder(0.27, 0.2, 0.36, 18);
  addPart(plant, flowerpot, cel("#b8653a"), [0, 0.18, 0]);
  const height = random.between(0.6, 1.15);
  const top = new Vector3(random.between(-0.12, 0.12), 0.3 + height, 0);
  const stem = cel(palette.darkLeaf);
  addRod(plant, new Vector3(0, 0.3, 0), top, [0.04, 0.03], stem);
  for (let leaf = 0; leaf < 4; leaf++) {
    const side = leaf % 2 ? 1 : -1;
    const color = leaf % 2 ? palette.leaf : palette.darkLeaf;
    const part = addPart(plant, createBall(0.2, 12, 8), cel(color), [
      side * 0.18,
      0.5 + (height * leaf) / 4.5,
      0,
    ]);
    part.scale.set(1.1, 0.32, 0.6);
    part.rotation.z = side * 0.5;
  }
  if (!hasTomato) return;
  const tomato = createBall(0.13, 14, 10);
  addPart(plant, tomato, cel(palette.red), [0.1, 0.55 + height * 0.5, 0.16]);
}

function addPumpkin(
  district: Object3D,
  x: number,
  z: number,
  size: number,
): void {
  const pumpkin = addThing(district, [x, 0, z]);
  for (let segment = 0; segment < 7; segment++) {
    const angle = segment * 0.898;
    const color = segment % 2 ? palette.orange : palette.darkOrange;
    const part = addPart(pumpkin, createBall(0.42 * size, 18, 12), cel(color), [
      Math.sin(angle) * 0.34 * size,
      0.4 * size,
      Math.cos(angle) * 0.34 * size,
    ]);
    part.scale.set(0.75, 0.95, 0.75);
  }
  const stalk = createCylinder(0.05 * size, 0.1 * size, 0.3 * size, 6);
  addPart(pumpkin, stalk, cel(palette.darkLeaf), [
    0,
    0.88 * size,
    0,
  ]).rotation.z = 0.3;
}

function buildCompostHeap(district: Object3D): void {
  const heap = addThing(district, [-19.8, 0, 20.5]);
  const soil = addPart(heap, createBall(1, 24, 14), cel("#5a4326"));
  soil.scale.set(1.3, 0.75, 0.9);
  const wood = cel(palette.plank);
  const gripEnd = new Vector3(1, 1.9, 0.1);
  addRod(heap, new Vector3(0.3, 0.4, 0.2), gripEnd, 0.04, wood);
  // The prongs of a fork that is stuck in the heap.
  for (const side of [-0.13, 0, 0.13]) {
    addRod(
      heap,
      new Vector3(0.3 + side, 0.4, 0.2),
      new Vector3(0.1 + side, -0.05, 0.25),
      [0.025, 0.015],
      cel(palette.steel),
    );
  }
}

function buildWaterTank(district: Object3D): void {
  const tank = addThing(district, [-11.6, 0, 13.5]);
  const body = createCylinder(0.6, 0.6, 1.5, 28);
  addPart(tank, body, cel(palette.teal), [0, 0.95, 0]);
  for (const y of [0.35, 1.55]) {
    const hoop = createCylinder(0.64, 0.64, 0.08, 28);
    addPart(tank, hoop, cel(palette.darkTeal), [0, y, 0]);
  }
  const base = createBox(1.2, 0.25, 1, 0.03);
  addPart(tank, base, cel(palette.oldWood), [0, 0.12, 0]);
}
