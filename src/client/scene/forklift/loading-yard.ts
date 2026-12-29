import type { Object3D } from "three";
import {
  countAll,
  type CrateYard,
  forklift,
} from "../../../shared/minigames/forklift.ts";
import { addContainer, createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { createTone, giveTone } from "../minigame/emphasis.ts";
import { addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { carPaints } from "./truck.ts";

export const wallZ = -7.4;
const wallHeight = 10;
/** Where the lamps hang that say who has how many crates. */
export const scoreY = 4.55;

const fieldColor = "#a3b1ab";
const railTone = createTone("setting", "#6b6a4e");
/** The wall and whatever stands around where nobody drives */
export const yardTone = createTone("surroundings", "#3f5563");

/** The loading yard of the market. Nothing in here moves. */
export function buildLoadingYard(yard: Object3D, size: CrateYard): void {
  const ground = createPanel(90, 60);
  layDown(addPart(yard, ground, cel("#4b6f72"), [0, -0.012, 16]));
  // Lighter than both forklifts and everybody on them
  const field = createPanel(2 * size.halfWidth, 2 * size.halfDepth);
  layDown(addPart(yard, field, cel(fieldColor), [0, -0.006, 0]));
  buildZones(yard, size);
  buildWall(yard, countAll(size.details.crews.flat().length));
  buildFences(yard, size);
  buildCorners(yard, size.halfWidth - forklift.halfWidth);
  addTracks(yard, size);
}

/** What belongs to whom. Light and dark, like the forklifts. */
function buildZones(
  yard: Object3D,
  { halfWidth, halfDepth, zoneX, slots }: CrateYard,
): void {
  const zones = [
    { side: -1, floor: "#b4c1a9", mark: "#d0d8c2" },
    { side: 1, floor: "#86a8b5", mark: "#a5c2ca" },
  ];
  const depth = 2 * halfDepth;
  const width = halfWidth - zoneX;
  for (const [team, { side, floor, mark }] of zones.entries()) {
    const middle = side * (zoneX + width / 2);
    const area = createPanel(width, depth);
    layDown(addPart(yard, area, cel(floor), [middle, 0, 0]));
    // One marked place for every crate, so everybody sees what still fits in.
    for (const { x, z } of slots[team] ?? []) {
      const spot = createPanel(1.02, 1.02);
      layDown(addDecal(yard, spot, flat(mark), [x, 0.004, z]));
      const inside = createPanel(0.84, 0.84);
      layDown(addDecal(yard, inside, flat(floor), [x, 0.006, z]));
    }
    const border = createPanel(0.22, depth);
    const paint = flat(carPaints[team]?.body ?? palette.bone);
    layDown(
      addDecal(yard, border, flat(palette.ink), [side * zoneX, 0.008, 0]),
    );
    layDown(
      addDecal(yard, createPanel(0.13, depth), paint, [side * zoneX, 0.012, 0]),
    );
  }
  const dashes = flat(palette.bone);
  for (let dash = 0; dash < 7; dash++) {
    const z = -halfDepth + 0.7 + (dash * (2 * halfDepth - 1.4)) / 6;
    layDown(addDecal(yard, createPanel(0.1, 0.7), dashes, [0, 0.004, z]));
  }
}

function buildWall(yard: Object3D, crateCount: number): void {
  const wall = createPanel(90, wallHeight);
  addPart(yard, wall, cel("#7f3f31"), [0, wallHeight / 2, wallZ]);
  const random = createRandom(31);
  const mortar = flat("#592a22");
  for (let brick = 0; brick < 120; brick++) {
    const stroke = createPanel(random.between(0.35, 0.8), 0.04);
    addDecal(yard, stroke, mortar, [
      random.between(-20, 20),
      Math.round(random.between(4, 32)) * 0.27,
      wallZ + 0.01,
    ]);
  }
  const ramp = createBox(90, 1, 1.5, 0.04);
  addPart(yard, ramp, cel("#8fa09a"), [0, 0.5, wallZ + 0.75]);
  const stripes = createHazardStripes(13, 0.28, 32);
  for (const x of [-13, 0, 13]) {
    addDecal(
      yard,
      createPanel(13, 0.28),
      cel("#ffffff", { drawing: stripes }),
      [x, 0.82, wallZ + 1.51],
    );
  }
  for (let buffer = 0; buffer < 13; buffer++) {
    const rubber = createBox(0.36, 0.42, 0.2, 0.04);
    addPart(yard, rubber, cel(palette.rubber), [
      (buffer - 6) * 1.7,
      0.32,
      wallZ + 1.56,
    ]);
  }
  for (const [x, isOpen] of [
    [-12.4, false],
    [-7.4, true],
    [-2.5, false],
    [2.5, true],
    [7.4, false],
    [12.4, true],
  ] as const) {
    buildDoor(yard, x, isOpen);
  }
  const gutter = createBox(90, 0.3, 0.5, 0.04);
  addPart(yard, gutter, cel(palette.darkTeal), [0, 5.7, wallZ + 0.25]);
  for (let column = 0; column < 9; column++) {
    addWindow(yard, (column - 4) * 3.4, column);
  }
  buildScoreboard(yard, crateCount);
}

function buildDoor(yard: Object3D, x: number, isOpen: boolean): void {
  const door = addThing(yard, [x, 1, wallZ]);
  addPart(
    door,
    createBox(3.2, 2.9, 0.14, 0.03),
    cel("#33262f"),
    [0, 1.45, 0.05],
  );
  if (isOpen) {
    const inside = createPanel(2.8, 2.6);
    addDecal(door, inside, flat(palette.windowLight), [0, 1.32, 0.13]);
    for (const [left, width, height] of [
      [-0.9, 0.7, 0.8],
      [-0.25, 0.55, 1.3],
      [0.85, 0.9, 0.6],
    ] as const) {
      const shape = createPanel(width, height);
      addDecal(door, shape, flat("#8c4a1c"), [left, height / 2, 0.14]);
    }
  }
  const from = isOpen ? 7 : 0;
  for (let slat = from; slat < 10; slat++) {
    const color = slat % 2 ? "#8fa3a8" : "#7d9197";
    const part = createBox(2.84, 0.25, 0.08, 0.02);
    addPart(door, part, cel(color), [0, 0.14 + slat * 0.27, 0.14]);
  }
}

function addWindow(yard: Object3D, x: number, column: number): void {
  const frame = createPanel(2.1, 1.7);
  addDecal(yard, frame, flat(palette.ink), [x, 7.3, wallZ + 0.02]);
  for (const side of [-1, 1]) {
    for (const row of [-1, 1]) {
      const isBright = (column * 3 + side + row * 2) % 4 === 0;
      const color = isBright ? palette.windowLight : palette.sunset;
      const pane = createPanel(0.88, 0.7);
      addDecal(yard, pane, flat(color), [
        x + side * 0.5,
        7.3 + row * 0.39,
        wallZ + 0.04,
      ]);
    }
  }
}

/** A board with one lamp for every crate. The lamps themselves are pieces. */
function buildScoreboard(yard: Object3D, crateCount: number): void {
  const board = giveTone(addThing(yard, [0, scoreY, wallZ + 0.5]), "NONE");
  const width = crateCount * 0.72 + 0.7;
  const plate = createBox(width, 0.95, 0.3, 0.05);
  addPart(board, plate, cel(palette.signboard));
  for (const side of [-1, 1]) {
    const paint = carPaints[side < 0 ? 0 : 1];
    const end = createBox(0.34, 1.15, 0.36, 0.05);
    addPart(board, end, cel(paint.body), [(side * width) / 2, 0, 0]);
    const arm = createBox(0.1, 0.1, 0.5, 0.02);
    addPart(board, arm, cel(palette.iron), [side * 3, 0.5, -0.3]);
  }
  for (let lamp = 0; lamp < crateCount; lamp++) {
    const socket = createCylinder(0.29, 0.29, 0.08, 20);
    const x = (lamp - (crateCount - 1) / 2) * 0.72;
    addPart(board, socket, cel(palette.iron), [x, 0, 0.17]).rotation.x =
      Math.PI / 2;
  }
}

/** Guard rails, or somebody would drive into the canal. */
function buildFences(
  yard: Object3D,
  { halfWidth, halfDepth }: CrateYard,
): void {
  const [endX, endZ] = [halfWidth + 0.22, halfDepth + 0.22];
  const addRail = (place: Position, length: number, isAcross: boolean) => {
    const rail = giveTone(addThing(yard, place), railTone);
    const size = isAcross ? [length, 0.34] : [0.34, length];
    const [width = 0, depth = 0] = size;
    addPart(
      rail,
      createBox(width, 0.34, depth, 0.05),
      cel(palette.acid),
      [0, 0.17, 0],
    );
    const count = Math.round(length / 0.9);
    for (let block = 0; block < count; block++) {
      const at = (block + 0.5) * (length / count) - length / 2;
      const [x, z] = isAcross ? [at, 0] : [0, at];
      const mark = isAcross ? [0.42, 0.36] : [0.36, 0.42];
      const [markWidth = 0, markDepth = 0] = mark;
      const shape = createBox(markWidth, 0.36, markDepth, 0.02);
      addPart(rail, shape, cel(palette.ink), [x, 0.17, z]);
    }
  };
  addRail([0, 0, endZ], 2 * endX + 0.34, true);
  addRail([0, 0, -endZ], 2 * endX + 0.34, true);
  for (const side of [-1, 1]) {
    addRail([side * endX, 0, 0], 2 * endZ - 0.34, false);
  }
}

/** @param shift How much further away everything is than with four figures. */
function buildCorners(yard: Object3D, shift: number): void {
  for (const side of [-1, 1]) {
    const moveOut = (x: number) => side * (x + shift);
    const colors =
      side < 0
        ? (["#c9b04a", "#8f7a20"] as const)
        : (["#2f7f92", "#1f5a6c"] as const);
    addContainer(yard, [moveOut(13.2), 0, -3.2], 6.4, colors);
    addContainer(yard, [moveOut(13.9), 1.5, -3.4], 6.4, ["#b5432c", "#8e2f1f"]);
    addContainer(yard, [moveOut(13.6), 0, 0.6], 6.4, ["#8a5aa8", "#64407c"]);
    addStandingBarrel(yard, [moveOut(10.3), 0, 4.6]);
    addStandingBarrel(yard, [moveOut(11.3), 0, 4.9]);
    addLamp(yard, moveOut(9.9), -5.85);
  }
}

function addLamp(yard: Object3D, x: number, z: number): void {
  const lamp = addThing(yard, [x, 0, z]);
  const iron = cel("#2f2a38");
  const side = -Math.sign(x);
  addPart(lamp, createCylinder(0.09, 0.13, 6.4, 14), iron, [0, 3.2, 0]);
  addPart(lamp, createBox(1.6, 0.13, 0.13, 0.03), iron, [side * 0.7, 6.3, 0]);
  addPart(lamp, createBox(0.8, 0.18, 0.4, 0.05), iron, [side * 1.4, 6.2, 0]);
  addDecal(lamp, createBall(0.16, 12, 8), flat(palette.lampCore), [
    side * 1.4,
    6.08,
    0,
  ]);
  const cone: FlatPoint[] = [
    [-0.3, 0],
    [0.3, 0],
    [2.1, -6.05],
    [-2.1, -6.05],
  ];
  const light = flat(palette.lampLight, { opacity: 0.15 });
  addDecal(lamp, createCutout(cone), light, [side * 1.4, 6.05, 0.02]);
  const pool = flat(palette.lampLight, { opacity: 0.24 });
  layDown(
    addDecal(yard, createDisc(2.2, 40), pool, [x + side * 1.4, 0.016, z + 0.4]),
  ).scale.y = 0.55;
}

/** Everybody brakes too late here, and has done so for years. */
function addTracks(yard: Object3D, { zoneX, halfDepth }: CrateYard): void {
  const { between } = createRandom(9);
  const rubber = flat("#8c9d99");
  for (let track = 0; track < 7; track++) {
    const [x, z] = [
      between(-zoneX, zoneX),
      between(1 - halfDepth, halfDepth - 1),
    ];
    const angle = between(-0.5, 0.5);
    const length = between(1.2, 2.8);
    for (const side of [-0.5, 0.5]) {
      const strip = createPanel(length, 0.13);
      const part = addDecal(yard, strip, rubber, [x, 0.003, z + side]);
      layDown(part).rotation.z = angle;
    }
  }
}
