import { type Object3D, Vector3 } from "three";
import { addNeon } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { addHangingLamp } from "../minigame/hall-props.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCapsule,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

export const wallZ = -5.2;
/** Half of how deep the strip is on which everybody stands. */
export const stripHalfDepth = 0.62;

const wallTiles: Drawing = {
  width: 1600,
  height: 480,
  draw(context) {
    const { between, pick } = createRandom(23);
    context.fillStyle = "#9db3a6";
    context.fillRect(0, 0, this.width, this.height);
    const [columns, rows] = [64, 16];
    const [wide, high] = [this.width / columns, this.height / rows];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const isBand = row === 9 || row === 10;
        const isOdd = between(0, 1) < 0.12;
        const usual = isBand ? "#b8432e" : "#dfe4cf";
        const odd = isBand
          ? "#9a3424"
          : pick(["#cfd8c2", "#eceddc", "#c2cfba"]);
        context.fillStyle = isOdd ? odd : usual;
        context.fillRect(column * wide + 1, row * high + 1, wide - 2, high - 2);
      }
    }
  },
};

const floorTiles: Drawing = {
  width: 1280,
  height: 640,
  draw(context) {
    const [columns, rows] = [32, 16];
    const size = this.width / columns;
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        context.fillStyle = (row + column) % 2 ? "#3f7d78" : "#54958c";
        context.fillRect(column * size, row * size, size, size);
        context.fillStyle = "#2f625f";
        context.fillRect(column * size, row * size, size, 2);
        context.fillRect(column * size, row * size, 2, size);
      }
    }
  },
};

/** The sausage kitchen behind the market. What is in them? Nobody asks. */
export function buildButchery(plan: Object3D, handX: number): void {
  const floor = createPanel(48, 24);
  const tiles = cel("#ffffff", { drawing: floorTiles });
  layDown(addPart(plan, floor, tiles, [0, 0, 5]));
  const wall = createPanel(48, 14.4);
  const paint = cel("#ffffff", { drawing: wallTiles });
  addPart(plan, wall, paint, [0, 3.6, wallZ]);
  const skirting = createBox(48, 0.5, 0.24, 0.03);
  addPart(plan, skirting, cel("#2f625f"), [0, 0.25, wallZ + 0.1]);
  buildStrip(plan, handX);
  buildRail(plan, handX);
  buildColdRoom(plan, -0.42 * handX);
  buildGrinder(plan, 0.55 * handX);
  buildKettle(plan, handX + 3.1, -3.4, "#c9862a");
  buildKettle(plan, -handX - 3.2, -3.5, "#8fa3a8");
  buildSign(plan, 0.1 * handX);
  for (const side of [-1, 1]) {
    addHangingLamp(plan, [side * handX * 0.62, 6, -2.2], 0);
  }
  buildStains(plan, handX);
}

/** Where everybody stands, and where the sausages touch the ground. */
function buildStrip(plan: Object3D, handX: number): void {
  const wide = 2 * handX - 1.3;
  const strip = createPanel(wide, 2 * stripHalfDepth);
  layDown(addDecal(plan, strip, cel("#efe0bc"), [0, 0.006, 0]));
  for (const side of [-1, 1]) {
    const line = createPanel(wide, 0.11);
    const z = side * (stripHalfDepth - 0.02);
    layDown(addDecal(plan, line, flat(palette.red), [0, 0.009, z]));
    const end = createPanel(0.11, 2 * stripHalfDepth);
    const x = (side * wide) / 2;
    layDown(addDecal(plan, end, flat(palette.red), [x, 0.009, 0]));
  }
  // It has been hit there a few thousand times already.
  const { between } = createRandom(3);
  for (let mark = 0; mark < 26; mark++) {
    const scratch = createPanel(between(0.3, 0.8), between(0.03, 0.06));
    const x = between(-wide / 2 + 0.6, wide / 2 - 0.6);
    const place = [x, 0.011, between(-0.16, 0.16)] as const;
    const part = layDown(addDecal(plan, scratch, flat("#c9a876"), place));
    part.rotation.z = between(-0.12, 0.12);
  }
}

/** Hams and strings of sausages, all along the wall. */
function buildRail(plan: Object3D, handX: number): void {
  const y = 4.35;
  const z = wallZ + 0.55;
  const rail = addThing(plan);
  const [from, to] = [-handX - 6, handX + 6];
  const iron = cel(palette.iron);
  addRod(rail, new Vector3(from, y, z), new Vector3(to, y, z), 0.06, iron);
  const { between, pick } = createRandom(52);
  const colors = ["#b8432e", "#8a2f28", "#d9693a", "#c8472b"] as const;
  let kind = 0;
  for (let x = from + 0.6; x < to; x += between(0.95, 1.25)) {
    kind++;
    // The sign and the cold room need the wall for themselves.
    if (Math.abs(x + 0.42 * handX) < 1.5) continue;
    if (Math.abs(x - 0.1 * handX) < 1.35) continue;
    const thing = addThing(plan, [x, y, z + 0.1]);
    const hook = createRing(0.1, 0.025, 6, 14);
    addPart(thing, hook, iron, [0, -0.08, 0]);
    if (kind % 3 === 0) buildHam(thing);
    else buildString(thing, pick(colors), 3 + (kind % 3));
  }
}

function buildHam(thing: Thing): void {
  const meat = createBall(0.36, 16, 12);
  const part = addPart(thing, meat, cel("#b8553a"), [0, -0.85, 0]);
  part.scale.set(0.95, 1.3, 0.8);
  const bone = createCylinder(0.05, 0.05, 0.4, 8);
  addPart(thing, bone, cel(palette.bone), [0, -0.3, 0]);
  const net = flat("#efe0bc", { isPulledForward: true });
  for (const y of [-0.62, -0.86, -1.1]) {
    const ring = createRing(0.335, 0.014, 4, 22);
    const string = addDecal(thing, ring, net, [0, y, 0]);
    string.rotation.x = Math.PI / 2;
    string.scale.set(1, 0.86, 1);
  }
}

function buildString(thing: Thing, color: string, count: number): void {
  for (let link = 0; link < count; link++) {
    const shape = createCapsule(0.105, 0.26, 12);
    const side = link % 2 ? 1 : -1;
    const place = [side * 0.05, -0.36 - link * 0.42, 0] as const;
    addPart(thing, shape, cel(color), place).rotation.z = side * 0.24;
  }
}

/** A door as thick as a safe, with something cold behind it. */
function buildColdRoom(plan: Object3D, x: number): void {
  const room = addThing(plan, [x, 0, wallZ + 0.05]);
  const frame = createBox(2.7, 3.5, 0.3, 0.05);
  addPart(room, frame, cel(palette.slate), [0, 1.75, 0]);
  const dark = createPanel(2.2, 3.1);
  addDecal(room, dark, flat("#17303f"), [0, 1.6, 0.16]);
  for (const [at, high] of [
    [-0.6, 2.5],
    [0.05, 2.7],
    [0.65, 2.45],
  ] as const) {
    const side: FlatPoint[] = [
      [-0.07, 0],
      [0.07, 0],
      [0.26, -0.6],
      [0.3, -1.2],
      [0.12, -1.55],
      [-0.14, -1.55],
      [-0.3, -1.2],
      [-0.24, -0.6],
    ];
    const piece = createSlab(side, 0.05);
    addPart(room, piece, flat("#6a2f38"), [at, high, 0.17]);
    const rib = createPanel(0.34, 0.04);
    for (const down of [0.75, 0.95, 1.15]) {
      addDecal(room, rib, flat("#c98a80"), [at, high - down, 0.23]);
    }
  }
  // Cold air falls out of it, and stays on the floor.
  for (const [at, size] of [
    [-0.7, 0.34],
    [-0.1, 0.42],
    [0.6, 0.36],
  ] as const) {
    const puff = createBall(size, 12, 8);
    const part = addPart(plan, puff, flat("#d6e8ea"), [
      x + at,
      0.1,
      wallZ + 0.5,
    ]);
    part.scale.y = 0.45;
    part.castShadow = false;
  }
  const door = addThing(plan, [x - 1.35, 0, wallZ + 0.2], -1.05);
  const leaf = createBox(2.3, 3.2, 0.26, 0.08);
  addPart(door, leaf, cel("#b9c9c6"), [-1.1, 1.65, 0]);
  const handle = createBox(0.14, 0.8, 0.16, 0.04);
  addPart(door, handle, cel(palette.iron), [-1.95, 1.7, 0.2]);
}

/** Things go in at the top. Better not to ask which ones. */
function buildGrinder(plan: Object3D, x: number): void {
  const grinder = addThing(plan, [x, 0, wallZ + 1.15], -0.18);
  const red = cel("#c9402a");
  const steel = cel(palette.steel);
  const table = createBox(2.5, 0.16, 1.3, 0.04);
  addPart(grinder, table, cel(palette.plank), [0, 1.05, 0]);
  for (const side of [-1, 1]) {
    const leg = createBox(0.16, 1, 1.1, 0.03);
    addPart(grinder, leg, cel(palette.darkPlank), [side * 1.05, 0.5, 0]);
  }
  addPart(grinder, createBox(1.2, 0.5, 0.8, 0.12), red, [0.1, 1.4, 0]);
  const body = createCylinder(0.46, 0.46, 1.4, 26);
  addPart(grinder, body, red, [0, 1.95, 0]).rotation.z = Math.PI / 2;
  const mouth = createCylinder(0.52, 0.52, 0.22, 26);
  addPart(grinder, mouth, steel, [-0.8, 1.95, 0]).rotation.z = Math.PI / 2;
  const funnel = createCylinder(0.72, 0.32, 0.75, 26);
  addPart(grinder, funnel, steel, [0.2, 2.7, 0]);
  const inside = createDisc(0.64, 26);
  layDown(addDecal(grinder, inside, flat("#4a2028"), [0.2, 3.082, 0]));
  // A boot that nobody misses yet.
  const boot = addPart(
    grinder,
    createCapsule(0.15, 0.3, 12),
    cel("#7a5630"),
    [0.3, 3.2, 0.1],
  );
  boot.rotation.z = -0.5;
  const crank = new Vector3(0.75, 1.95, 0);
  const elbow = new Vector3(1.15, 1.95, 0.05);
  const grip = new Vector3(1.15, 2.6, 0.05);
  addRod(grinder, crank, elbow, 0.07, steel);
  addRod(grinder, elbow, grip, 0.07, steel);
  const knob = createCylinder(0.1, 0.1, 0.34, 12);
  addPart(grinder, knob, cel(palette.darkPlank), [1.15, 2.6, 0.2]).rotation.x =
    Math.PI / 2;
  // The latest one is not finished yet.
  const path = [
    [-0.9, 1.95, 0],
    [-1.25, 1.85, 0.1],
    [-1.38, 1.45, 0.2],
    [-1.1, 1.24, 0.35],
    [-0.7, 1.24, 0.42],
  ].map(([a = 0, b = 0, c = 0]) => new Vector3(a, b, c));
  const sausage = createTube(path, { radius: 0.13, segments: 26, sides: 12 });
  addPart(grinder, sausage, cel("#d9693a"));
}

function buildKettle(
  plan: Object3D,
  x: number,
  z: number,
  color: string,
): void {
  const kettle = addThing(plan, [x, 0, z]);
  const body = createCylinder(1.25, 1.12, 1.7, 36);
  addPart(kettle, body, cel(color), [0, 1.05, 0]);
  const rim = createRing(1.25, 0.09, 8, 40);
  addPart(kettle, rim, cel(palette.iron), [0, 1.9, 0]).rotation.x = Math.PI / 2;
  const broth = createDisc(1.17, 36);
  layDown(addDecal(kettle, broth, cel("#d9a04a"), [0, 1.86, 0]));
  for (const [at, front, turn] of [
    [-0.5, 0.3, 0.4],
    [0.35, 0.45, -0.5],
    [0.2, -0.4, 1.2],
  ] as const) {
    const shape = createCapsule(0.14, 0.5, 12);
    const part = addPart(kettle, shape, cel("#c8472b"), [at, 1.9, front]);
    part.rotation.set(Math.PI / 2, 0, turn);
  }
  for (const side of [-1, 1]) {
    const handle = createRing(0.2, 0.05, 8, 18);
    addPart(kettle, handle, cel(palette.iron), [side * 1.3, 1.45, 0]);
  }
  const plinth = createCylinder(1.2, 1.3, 0.24, 30);
  addPart(kettle, plinth, cel("#2f2a38"), [0, 0.12, 0]);
}

/** Two sausages, crossed like swords. Nobody needs words for that. */
function buildSign(plan: Object3D, x: number): void {
  const board = addThing(plan, [x, 4.05, wallZ + 0.16]);
  addPart(board, createBox(2.3, 1.7, 0.2, 0.1), cel("#241a2c"));
  const bow = (side: number): FlatPoint[] => [
    [-0.8 * side, -0.48],
    [-0.42 * side, -0.24],
    [0, 0.04],
    [0.42 * side, 0.26],
    [0.8 * side, 0.38],
  ];
  addNeon(
    board,
    [
      { points: bow(1), color: palette.neonOrange },
      { points: bow(-1), color: palette.neonOrange },
      {
        points: [
          [-0.3, 0.42],
          [-0.42, 0.62],
          [-0.2, 0.72],
          [0, 0.76],
          [0.2, 0.72],
          [0.42, 0.62],
          [0.3, 0.42],
        ],
        color: palette.neonYellow,
        isClosed: true,
      },
    ],
    [0, 0, 0.16],
    { radius: 0.06, segments: 40, sides: 8, tension: 0.5 },
  );
}

function buildStains(plan: Object3D, handX: number): void {
  const { between, pick } = createRandom(19);
  for (let stain = 0; stain < 22; stain++) {
    const z = stain % 2 ? between(-3.6, -1.2) : between(1.1, 3.6);
    const x = between(-handX - 3, handX + 3);
    const shape = createDisc(between(0.08, 0.34), 11, between(0, 3));
    const paint = flat(pick(["#2f625f", "#2f625f", "#8a3a30"]));
    layDown(addDecal(plan, shape, paint, [x, 0.005, z])).scale.y = 0.55;
  }
  const block = addThing(plan, [handX + 2.7, 0, 1.5], -0.3);
  addPart(
    block,
    createBox(1.5, 1.1, 1.2, 0.05),
    cel(palette.plank),
    [0, 0.55, 0],
  );
  const blade: FlatPoint[] = [
    [0, 0],
    [0.72, 0],
    [0.72, 0.42],
    [0, 0.46],
  ];
  const cleaver = createSlab(blade, 0.05);
  const part = addPart(block, cleaver, cel(palette.steel), [-0.5, 1.02, 0.1]);
  part.rotation.z = 0.3;
  const grip = createBlock(0.42, 0.11, 0.08);
  addPart(block, grip, cel(palette.darkPlank), [0.36, 1.52, 0.12]).rotation.z =
    0.3;
  for (const [y, wide] of [
    [0.24, 1.46],
    [0.78, 1.46],
  ] as const) {
    const band = createBox(wide + 0.1, 0.1, 1.26, 0.02);
    addPart(block, band, cel(palette.iron), [0, y, 0]);
  }
}
