import { type Object3D, Vector3 } from "three";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { addHangingLamp, addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCapsule,
  createCloth,
  createCylinder,
  createPanel,
  createRing,
  createTube,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { brimY } from "./measures.ts";

// Everything in here stands still in the world. But the picture stays with the
// vinegar, so all of it sinks while the jar fills up.

/** Below the rim, where the jar stands. */
export const floorY = -7.6;
const wallZ = -12.5;
/** Above the rim, where the pipe ends. */
export const pipeY = 3.4;
/** So much of the rim is there. The rest would be in front of everybody. */
const halfOpening = Math.PI * 0.36;

const colors = {
  wall: "#4a2c46",
  darkWall: "#3a2138",
  floor: "#4d5a63",
  shelf: "#8a4a26",
  darkShelf: "#6a361c",
} as const;

/** The glass above the vinegar, with its rim and the label at the back. */
export function buildGlass(plan: Object3D, radius: number): void {
  const outer = radius + 0.1;
  const glass = createCloth(
    [
      [outer, floorY],
      [outer, brimY],
    ],
    halfOpening,
  );
  addDecal(plan, glass, flat("#bfe6d2", { opacity: 0.13 }));
  const rim = addThing(plan);
  for (const [height, thickness, reach] of [
    [brimY, 0.24, outer + 0.05],
    [brimY - 0.75, 0.13, outer + 0.08],
    [brimY - 1.15, 0.13, outer + 0.08],
  ] as const) {
    const points = Array.from({ length: 33 }, (_, point) => {
      const share = point / 32;
      const angle = halfOpening + share * (2 * Math.PI - 2 * halfOpening);
      return new Vector3(
        Math.sin(angle) * reach,
        height,
        Math.cos(angle) * reach,
      );
    });
    const shape = { radius: thickness, segments: 64, sides: 8 };
    const ring = addPart(rim, createTube(points, shape), cel("#a8cdbb"));
    // A shadow of it would lie across the whole jar.
    ring.castShadow = false;
    // Where it was cut open for the audience.
    for (const end of [points[0], points.at(-1)]) {
      const cap = createBall(thickness * 1.03, 14, 10);
      const place = end?.toArray() ?? [0, 0, 0];
      addPart(rim, cap, cel(palette.bone), place).castShadow = false;
    }
  }
  addMarks(plan, outer - 0.04);
  addShine(plan, outer - 0.05);
}

/** Like on a measuring cup, so that everybody sees how fast it rises. */
function addMarks(plan: Object3D, reach: number): void {
  const paint = flat(palette.bone);
  for (let mark = 0; mark < 24; mark++) {
    const isLong = mark % 4 === 0;
    const y = brimY - 1.6 - mark * 0.25;
    for (const side of [-1, 1]) {
      const angle = Math.PI + side * 0.62;
      const width = isLong ? 0.8 : 0.4;
      const decal = addDecal(plan, createPanel(width, 0.07), paint, [
        Math.sin(angle) * reach,
        y,
        Math.cos(angle) * reach,
      ]);
      decal.rotation.y = angle + Math.PI;
    }
  }
}

function addShine(plan: Object3D, reach: number): void {
  for (const [aside, width] of [
    [-0.95, 0.5],
    [-1.13, 0.16],
    [1.08, 0.3],
  ] as const) {
    const angle = Math.PI + aside;
    const shine = flat("#ffffff", { opacity: 0.16 });
    const height = brimY - 1.4 - floorY;
    const decal = addDecal(plan, createPanel(width, height), shine, [
      Math.sin(angle) * reach,
      brimY - 1.4 - height / 2,
      Math.cos(angle) * reach,
    ]);
    decal.rotation.y = angle + Math.PI;
  }
}

/** Where the market pickles whatever nobody has bought. */
export function buildPantry(plan: Object3D, radius: number): void {
  const floor = createPanel(60, 40);
  layDown(addPart(plan, floor, cel(colors.floor), [0, floorY, -2]));
  const wall = createBlock(60, 26, 0.4);
  addPart(plan, wall, cel("#ffffff", { drawing: brickwork }), [
    0,
    floorY + 13,
    wallZ - 0.2,
  ]);
  for (const x of [-15.4, 0, 15.4]) addShelf(plan, x);
  for (const x of [-7.7, 7.7]) {
    const post = createBox(1.1, 26, 0.9, 0.05);
    addPart(plan, post, cel(colors.darkWall), [x, floorY + 13, wallZ + 0.4]);
  }
  for (const [x, z] of [
    [-8.6, -7.6],
    [-9.9, -6.6],
    [9.2, -7.4],
    [10.6, -7],
    [9.9, -5.9],
  ] as const) {
    addStandingBarrel(plan, [x, floorY, z]);
  }
  for (const x of [-5.6, 5.6]) {
    addHangingLamp(plan, [x, brimY + 2.2, -9.4], floorY).castShadow = false;
  }
  addPipe(plan, radius);
}

/** Bricks, but only a few of them, as in every drawing of a wall. */
const brickwork: Drawing = {
  width: 1024,
  height: 444,
  draw(context) {
    const { between } = createRandom(3);
    context.fillStyle = colors.wall;
    context.fillRect(0, 0, this.width, this.height);
    const [rows, columns] = [44, 46];
    const [width, height] = [this.width / columns, this.height / rows];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        if (between(0, 1) > 0.14) continue;
        context.fillStyle = between(0, 1) < 0.5 ? "#5d3a55" : colors.darkWall;
        const left = (column + (row % 2) / 2) * width;
        context.fillRect(left, row * height, width - 2, height - 2);
      }
    }
  },
};

/** Up to the ceiling, with a small jar for everybody who was sour before. */
function addShelf(plan: Object3D, x: number): void {
  const { between, pick } = createRandom(70 + Math.round(x));
  const shelf = addGroup(plan, [x, floorY, wallZ + 0.9]);
  const width = 13.2;
  const rack = addThing(shelf);
  for (const side of [-1, 0, 1]) {
    const post = createBox(0.28, 14, 1.4, 0.03);
    const place: Position = [side * (width / 2 - 0.1), 7, 0];
    addPart(rack, post, cel(colors.darkShelf), place);
  }
  for (let row = 0; row < 6; row++) {
    const y = 0.35 + row * 2.05;
    const board = createBox(width, 0.2, 1.5, 0.03);
    addPart(rack, board, cel(colors.shelf), [0, y, 0]);
    for (let left = -width / 2 + 0.95; left < width / 2 - 0.6;) {
      const size = pick([0.5, 0.58, 0.46]);
      const kind = pick(shelfPlan);
      if (kind !== "GAP" && Math.abs(left) > 0.7) {
        addJar(shelf, [left, y + 0.1, between(-0.1, 0.2)], size, kind);
      }
      left += 2 * size + between(0.12, 0.4);
    }
  }
}

const shelfPlan = ["PICKLES", "PICKLES", "BEETS", "ONIONS", "GAP"] as const;

const contents = {
  PICKLES: { broth: "#8d9a34", thing: "#48702a", lid: palette.red },
  BEETS: { broth: "#7a1f3a", thing: "#a8325a", lid: palette.bone },
  ONIONS: { broth: "#c2a856", thing: "#efe4c8", lid: palette.teal },
} as const;

function addJar(
  shelf: Object3D,
  [x, y, z]: Position,
  size: number,
  kind: keyof typeof contents,
): void {
  const { broth, thing, lid } = contents[kind];
  const jar = addThing(shelf, [x, y, z]);
  const height = size * 2.5;
  const body = createCylinder(size, size, height, 18);
  addPart(jar, body, cel(broth), [0, height / 2, 0]);
  const neck = createCylinder(size * 0.86, size * 0.86, 0.12, 18);
  addPart(jar, neck, cel(palette.bone), [0, height + 0.04, 0]);
  const cap = createCylinder(size * 0.94, size * 0.94, 0.2, 18);
  addPart(jar, cap, cel(lid), [0, height + 0.18, 0]);
  for (const [aside, turn] of [
    [-0.45, 0.12],
    [0.02, -0.06],
    [0.48, 0.1],
  ] as const) {
    const angle = aside * 1.35;
    const inside = createCapsule(size * 0.15, height * 0.5, 9);
    const part = addPart(jar, inside, cel(thing), [
      Math.sin(angle) * size * 0.92,
      height * 0.5,
      Math.cos(angle) * size * 0.92,
    ]);
    part.rotation.z = turn;
    part.castShadow = false;
  }
  const label = createPanel(size * 1.05, height * 0.34);
  const paper = addPart(jar, label, cel(palette.bone), [
    0,
    height * 0.42,
    size * 1.13,
  ]);
  paper.castShadow = false;
}

/** Comes from above, and nobody remembers how to turn it off. */
function addPipe(plan: Object3D, radius: number): void {
  const { x, z } = findPourPlace(radius);
  const pipe = addThing(plan);
  const red = cel(palette.rust);
  const curve = [
    [x - 7, pipeY + 1.6, z - 3.6],
    [x - 3, pipeY + 1.6, z - 1.8],
    [x - 0.7, pipeY + 1.5, z - 0.4],
    [x, pipeY + 0.8, z],
    [x, pipeY, z],
  ].map(([px = 0, py = 0, pz = 0]) => new Vector3(px, py, pz));
  const shape = { radius: 0.34, segments: 34, sides: 14 };
  addPart(pipe, createTube(curve, shape), red);
  const mouth = createRing(0.36, 0.1, 8, 20);
  layDown(addPart(pipe, mouth, cel(palette.acid), [x, pipeY, z]));
}

/** Close to the glass, where it is in nobody's way. */
export function findPourPlace(radius: number): { x: number; z: number } {
  const angle = Math.PI * 1.13;
  const reach = radius - 0.35;
  return { x: Math.sin(angle) * reach, z: Math.cos(angle) * reach };
}
