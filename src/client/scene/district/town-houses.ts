import { type Object3D, Vector3 } from "three";
import { cel, flat, light } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addGroup, addPart, type Position } from "../ink/parts.ts";
import {
  createBlock,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom, type Random } from "../shapes/random.ts";
import { glow } from "./glow.ts";

/** What the town around the district is built from. All fronts face south. */

export interface HouseDesign {
  readonly width: number;
  readonly depth: number;
  /** Up to where the roof starts */
  readonly height: number;
  readonly gable: number;
  /** How far the top is moved to the side */
  readonly lean: number;
  readonly wall: string;
  readonly roof: string;
  readonly seed: number;
}

const windowTones = [
  palette.windowLight,
  "#ffb03a",
  "#ffd76a",
  "#ef8a24",
] as const;
const frameColor = "#1d151f";

/** A house that was straight once, with a gable to the street. */
export function addHouse(
  parent: Object3D,
  position: Position,
  design: HouseDesign,
  turn = 0,
): void {
  const { width, depth, height, gable, lean, wall, roof, seed } = design;
  const random = createRandom(seed);
  const house = addGroup(parent, position);
  house.rotation.y = turn;
  const half = width / 2;
  const left: FlatPoint = [lean - half * random.between(0.96, 1.1), height];
  const right: FlatPoint = [
    lean + half * random.between(0.96, 1.1),
    height * random.between(0.94, 1.04),
  ];
  const top: FlatPoint = [
    lean + half * random.between(-0.25, 0.25),
    height + gable,
  ];
  const outline: FlatPoint[] = [[-half, 0], [half, 0], right, top, left];
  addPart(house, createSlab(outline, depth), cel(wall), [0, 0, -depth]);
  for (const eave of [left, right]) {
    addRoofSide(house, top, eave, depth, roof);
  }
  const chimneyAt = lean + half * random.between(-0.6, 0.6);
  const chimney = addGroup(house, [chimneyAt, height, -depth * 0.55]);
  chimney.rotation.z = random.between(-0.08, 0.08);
  const tall = gable + 0.75;
  const brick = cel("#5a2f34");
  addPart(chimney, createBlock(0.42, tall, 0.42), brick, [0, tall / 2, 0]);
  const cap = createBlock(0.58, 0.14, 0.58);
  addPart(chimney, cap, cel(frameColor), [0, tall, 0]);

  const floors = Math.max(1, Math.floor((height - 0.9) / 1.25));
  const columns = Math.max(1, Math.round(width / 1.25));
  for (let floor = 0; floor < floors; floor++) {
    for (let column = 0; column < columns; column++) {
      const y = 1.7 + floor * 1.25;
      const slant = lean * (y / height);
      const x = slant + ((column + 0.5) / columns - 0.5) * width * 0.86;
      addWindow(house, [x + random.between(-0.06, 0.06), y, 0.01], random);
    }
  }
  if (gable > 1) addWindow(house, [top[0], height + 0.25, 0.01], random, 0.7);
  const door = random.between(-0.3, 0.3) * width;
  addDecal(house, createPanel(0.72, 1.12), cel(frameColor), [
    door,
    0.56,
    0.012,
  ]);
  addDecal(
    house,
    createPanel(0.56, 1),
    cel(random.pick(["#7a3a2c", "#2f5a5c", "#6b5a34"])),
    [door, 0.5, 0.018],
  );
  for (const side of [-1, 1]) {
    const flank = addGroup(house, [side * half * 1.06, 0, -depth / 2]);
    flank.rotation.y = (side * Math.PI) / 2;
    for (let floor = 0; floor < floors; floor++) {
      const place: Position = [
        random.between(-0.5, 0.5),
        1.6 + floor * 1.25,
        0.12,
      ];
      addWindow(flank, place, random);
    }
  }
  // Some bricks shine through the plaster.
  for (let brickCount = 0; brickCount < 7; brickCount++) {
    const at: Position = [
      random.between(-0.42, 0.42) * width,
      random.between(0.4, height - 0.2),
      0.008,
    ];
    addDecal(house, createPanel(0.34, 0.09), cel("#33232d"), at);
  }
}

function addRoofSide(
  house: Object3D,
  top: FlatPoint,
  eave: FlatPoint,
  depth: number,
  color: string,
): void {
  const [across, down] = [eave[0] - top[0], eave[1] - top[1]];
  const length = Math.hypot(across, down) + 0.42;
  const side = addGroup(house, [top[0], top[1] + 0.05, -depth / 2]);
  side.rotation.z = Math.atan2(down, across);
  const slab = createBlock(length, 0.16, depth + 0.5);
  addPart(side, slab, cel(color), [length / 2 - 0.05, 0.02, 0]);
}

/** Somebody is still awake, or somebody forgot to pay for the light. */
function addWindow(
  house: Object3D,
  [x, y, z]: Position,
  random: Random,
  size = 1,
): void {
  const [width, height] = [0.56 * size, 0.76 * size];
  const window = addGroup(house, [x, y, z]);
  window.rotation.z = random.between(-0.05, 0.05);
  const frame = createPanel(width + 0.16, height + 0.16);
  addDecal(window, frame, cel(frameColor));
  const isLit = random.between(0, 1) < 0.58;
  const glass = createPanel(width, height);
  const paint = isLit ? flat(random.pick(windowTones)) : cel("#26394a");
  addDecal(window, glass, paint, [0, 0, 0.006]);
  const bar = cel(frameColor);
  addDecal(window, createPanel(0.05, height), bar, [0, 0, 0.012]);
  addDecal(window, createPanel(width, 0.05), bar, [0, height * 0.12, 0.012]);
  if (!isLit) return;
  const shine = createPanel(2.3 * size, 2.5 * size);
  addDecal(window, shine, light("#ff9a3a", 0.32, glow), [0, 0, 0.05]);
}

export interface WarehouseDesign {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly wall: string;
  readonly roof: string;
  /** How many teeth the roof has */
  readonly teeth: number;
  readonly seed: number;
}

/** A hall with a roof like a saw and a gate that is never quite closed. */
export function addWarehouse(
  parent: Object3D,
  position: Position,
  { width, depth, height, wall, roof, teeth, seed }: WarehouseDesign,
  turn = 0,
): void {
  const random = createRandom(seed);
  const hall = addGroup(parent, position);
  hall.rotation.y = turn;
  const size = [width, height, depth] as const;
  addPart(hall, createBlock(...size), cel(wall), [0, height / 2, -depth / 2]);
  const edge = createBlock(width + 0.3, 0.2, depth + 0.3);
  addPart(hall, edge, cel(roof), [0, height, -depth / 2]);
  const span = width / teeth;
  for (let tooth = 0; tooth < teeth; tooth++) {
    const shape: FlatPoint[] = [
      [0, 0],
      [span, 0],
      [span * 0.94, 0.95 + random.between(-0.15, 0.15)],
    ];
    const x = -width / 2 + tooth * span;
    const slab = createSlab(shape, depth);
    addPart(hall, slab, cel(roof), [x, height + 0.08, -depth]);
  }
  const gateHeight = Math.min(2, height * 0.66);
  const gates = Math.max(1, Math.round(width / 4.2));
  for (let gate = 0; gate < gates; gate++) {
    const x = ((gate + 0.5) / gates - 0.5) * width;
    const open = random.between(0.12, 0.45) * gateHeight;
    const frame = createPanel(2.2, gateHeight + 0.14);
    addDecal(hall, frame, cel(frameColor), [x, gateHeight / 2 + 0.07, 0.01]);
    const inside = createPanel(1.94, open);
    addDecal(hall, inside, flat(palette.windowLight), [x, open / 2, 0.016]);
    const shutter = createPanel(1.94, gateHeight - open);
    const middle = open + (gateHeight - open) / 2;
    addDecal(hall, shutter, cel("#5d6f76"), [x, middle, 0.016]);
    for (let line = 0; line < 4; line++) {
      const y = open + ((line + 0.6) / 4.4) * (gateHeight - open);
      const slat = createPanel(1.94, 0.05);
      addDecal(hall, slat, cel("#35444c"), [x, y, 0.022]);
    }
    const shine = createPanel(4, 2.6);
    addDecal(hall, shine, light("#ff9a3a", 0.3, glow), [x, 0.5, 0.06]);
  }
}

/** A tank on thin legs. Everybody in town drinks from it, sadly. */
export function addWaterTank(
  parent: Object3D,
  position: Position,
  height: number,
  color: string,
): void {
  const tank = addGroup(parent, position);
  const iron = cel("#2f2a38");
  const [top, foot] = [0.75, 1.05];
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  for (const [x, z] of corners) {
    const from = new Vector3(x * foot, 0, z * foot);
    const to = new Vector3(x * top, height, z * top);
    addBeam(tank, from, to, 0.09, iron.color);
  }
  for (const side of [-1, 1]) {
    const from = new Vector3(-side * foot, height * 0.15, foot * 0.95);
    const to = new Vector3(side * top, height * 0.85, top * 1.05);
    addBeam(tank, from, to, 0.05, iron.color);
  }
  const barrel = createCylinder(1.35, 1.35, 1.9, 14);
  addPart(tank, barrel, cel(color), [0, height + 0.95, 0]);
  for (const y of [0.3, 1.6]) {
    const hoop = createCylinder(1.4, 1.4, 0.12, 14);
    addPart(tank, hoop, iron, [0, height + y, 0]);
  }
  addPart(tank, createCone(1.6, 0.8, 14), iron, [0, height + 2.3, 0]);
}

/** Like a rod, but with few corners, because the town has many of them. */
export function addBeam(
  parent: Object3D,
  from: Vector3,
  to: Vector3,
  radius: number,
  color: string,
): void {
  const beam = createCylinder(radius, radius, from.distanceTo(to), 5);
  const part = addPart(parent, beam, cel(color));
  const way = to.clone().sub(from);
  part.position.copy(from).addScaledVector(way, 0.5);
  part.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), way.normalize());
}

/** Belongs to a factory that closed. It smokes anyway. */
export function addFactoryChimney(
  parent: Object3D,
  [x, y, z]: Position,
  height: number,
): void {
  const chimney = addGroup(parent, [x, y, z]);
  chimney.rotation.z = 0.03;
  const parts = 5;
  for (let part = 0; part < parts; part++) {
    const radiusAt = (share: number) => 0.78 - share * 0.3;
    const size = height / parts;
    const shape = createCylinder(
      radiusAt((part + 1) / parts),
      radiusAt(part / parts),
      size,
      12,
    );
    const color = part === 3 ? "#a89a86" : part % 2 ? "#6b3436" : "#7a3d3a";
    addPart(chimney, shape, cel(color), [0, (part + 0.5) * size, 0]);
  }
  const rim = createCylinder(0.62, 0.55, 0.3, 12);
  addPart(chimney, rim, cel(frameColor), [0, height, 0]);
}

/** A van that has not moved since its tax ran out */
export function addVan(
  parent: Object3D,
  position: Position,
  turn: number,
  color: string,
): void {
  const van = addGroup(parent, position);
  van.rotation.y = turn;
  const body: FlatPoint[] = [
    [-2, 0.4],
    [2.05, 0.4],
    [2.1, 1.05],
    [1.45, 1.25],
    [1.05, 2],
    [-1.95, 2.08],
  ];
  addPart(van, createSlab(body, 1.6), cel(color), [0, 0, -0.8]);
  addPart(
    van,
    createBlock(4.2, 0.16, 1.68),
    cel(palette.iron),
    [0.02, 0.46, 0],
  );
  const glass: FlatPoint[] = [
    [0.25, 1.25],
    [1.3, 1.25],
    [0.98, 1.85],
    [0.25, 1.87],
  ];
  for (const side of [-1, 1]) {
    addDecal(van, createCutout(glass), cel("#223642"), [0, 0, side * 0.812]);
    const stripe = createPanel(2.1, 0.22);
    addDecal(van, stripe, cel(palette.bone), [-0.9, 1.1, side * 0.812]);
    for (const x of [-1.25, 1.25]) {
      const tire = createCylinder(0.4, 0.4, 0.2, 14);
      const wheel = addPart(van, tire, cel(palette.rubber), [
        x,
        0.4,
        side * 0.78,
      ]);
      wheel.rotation.x = Math.PI / 2;
      const hub = createDisc(0.16, 8);
      addDecal(van, hub, cel(palette.steel), [x, 0.4, side * 0.89]);
    }
    const lamp = createBlock(0.06, 0.2, 0.3);
    addPart(van, lamp, cel(palette.bone), [2.09, 0.8, side * 0.55]);
  }
}

/** Wires hang from house to house, nobody knows what they are for. */
export function addWire(parent: Object3D, from: Position, to: Position): void {
  const [start, end] = [new Vector3(...from), new Vector3(...to)];
  const pieces = 7;
  const sag = start.distanceTo(end) * 0.09;
  const at = (share: number) => {
    const point = start.clone().lerp(end, share);
    point.y -= sag * 4 * share * (1 - share);
    return point;
  };
  for (let piece = 0; piece < pieces; piece++) {
    const [first, last] = [at(piece / pieces), at((piece + 1) / pieces)];
    const rod = createCylinder(0.025, 0.025, first.distanceTo(last), 3);
    const part = addDecal(parent, rod, cel(palette.ink));
    part.position.copy(first).lerp(last, 0.5);
    part.quaternion.setFromUnitVectors(
      new Vector3(0, 1, 0),
      last.sub(first).normalize(),
    );
  }
}

/** A pole with two arms for the wires */
export function addWirePole(parent: Object3D, position: Position): void {
  const pole = addGroup(parent, position);
  pole.rotation.z = position[0] % 2 ? 0.04 : -0.05;
  const wood = "#4a3426";
  addBeam(pole, new Vector3(), new Vector3(0, 5.2, 0), 0.1, wood);
  for (const y of [4.5, 4.95]) {
    addPart(pole, createBlock(1.3, 0.1, 0.1), cel(wood), [0, y, 0]);
  }
}
