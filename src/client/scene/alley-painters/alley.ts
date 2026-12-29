import { type Object3D, Vector3 } from "three";
import { findAlley } from "../../../shared/minigames/alley-painters.ts";
import { findPattern } from "../../minigames/alley-painters/patterns.ts";
import { addNeon, type NeonTube } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  addThing,
  layDown,
  type Position,
  type Thing,
  toVector,
} from "../ink/parts.ts";
import { addSunset } from "../minigame/yard-props.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCapsule,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

/** How far the houses stand back behind the stones, for the pavement. */
export const pavementDepth = 1.25;
const curbHeight = 0.16;

interface House {
  /** Of the whole front, in meters. */
  readonly width: number;
  readonly wall: string;
  readonly timber: string;
  readonly shutters: string;
  /** Where the door is, as a share of the width from the middle. */
  readonly door: number;
}

const houses: readonly House[] = [
  {
    width: 4.3,
    wall: "#c96b3f",
    timber: "#5a2a22",
    shutters: "#2f7f92",
    door: 0.24,
  },
  {
    width: 3.7,
    wall: "#d9b45c",
    timber: "#6b3f22",
    shutters: "#9a2a1c",
    door: -0.22,
  },
  {
    width: 4.6,
    wall: "#5f8f8a",
    timber: "#27404a",
    shutters: "#d9641a",
    door: 0.27,
  },
  {
    width: 3.9,
    wall: "#b5546a",
    timber: "#54263a",
    shutters: "#4c7a28",
    door: -0.25,
  },
  {
    width: 4.4,
    wall: "#8f7ab0",
    timber: "#3b2d54",
    shutters: "#c48a4a",
    door: 0.2,
  },
  {
    width: 4.1,
    wall: "#cf8a4a",
    timber: "#5e3a20",
    shutters: "#1f5a6c",
    door: -0.24,
  },
];

/** Whoever painted here before never finished, either. */
export function buildAlley(
  plan: Object3D,
  figureCount: number,
  colors: readonly string[],
): void {
  const { halfWidth, halfDepth } = findAlley(figureCount);
  buildGround(plan, halfWidth, halfDepth);
  const wallZ = -halfDepth - pavementDepth;
  addSunset(plan, { backZ: wallZ - 8, leftX: -halfWidth - 16 });
  // The explanation shows more of the left side.
  let x = -halfWidth - 16;
  for (let index = 3; x < halfWidth + 3; index++) {
    const house = houses[index % houses.length] as House;
    buildHouse(plan, house, [x + house.width / 2, curbHeight, wallZ], index);
    x += house.width + 0.06;
  }
  buildScaffold(plan, [halfWidth * 0.52, curbHeight, wallZ + 0.55], colors);
  buildStock(plan, [-halfWidth * 0.36, curbHeight, wallZ + 0.62], colors);
  for (const side of [-1, 1]) buildSide(plan, side, halfWidth, halfDepth);
  buildLaundry(plan, halfWidth, wallZ + 1.1);
  buildGutter(plan, halfWidth, halfDepth);
}

/** Where everything ends up that runs down the alley. */
function buildGutter(
  plan: Object3D,
  halfWidth: number,
  halfDepth: number,
): void {
  const { between, pick } = createRandom(12);
  const top = 0.056;
  for (const x of [-0.55 * halfWidth, 0.6 * halfWidth]) {
    const hole = flat(palette.ink, { isPulledForward: true });
    const place: Position = [x, top, halfDepth + 0.75];
    layDown(addDecal(plan, createPanel(1.3, 0.5), hole, place));
    for (let bar = 0; bar < 7; bar++) {
      const steel = flat("#8b8399", { isPulledForward: true });
      const at: Position = [x + bar * 0.18 - 0.54, top + 0.004, place[2]];
      layDown(addDecal(plan, createPanel(0.08, 0.42), steel, at));
    }
  }
  // Whoever went home yesterday has left traces, too.
  for (let print = 0; print < 26; print++) {
    const color = pick([palette.red, palette.acid, palette.purple, "#5fd0c5"]);
    const paint = flat(color, { isPulledForward: true });
    const place: Position = [
      between(-halfWidth - 1, halfWidth + 1),
      top,
      halfDepth + between(0.4, 1.9),
    ];
    const drop = createDisc(between(0.04, 0.17), 11);
    layDown(addDecal(plan, drop, paint, place)).scale.x = between(1, 1.7);
  }
}

function buildGround(
  plan: Object3D,
  halfWidth: number,
  halfDepth: number,
): void {
  layDown(addPart(plan, createPanel(60, 40), cel("#57516a"), [0, -0.03, 4]));
  const [wide, deep] = [2 * halfWidth, 2 * halfDepth];
  const slabs = [
    [0, -halfDepth - pavementDepth / 2, 60, pavementDepth],
    [-halfWidth - 5, 0, 10, deep],
    [halfWidth + 5, 0, 10, deep],
    [0, halfDepth + 3, 60, 6],
  ] as const;
  const { between, pick } = createRandom(31);
  for (const [x, z, width, depth] of slabs) {
    const isFront = z > halfDepth;
    // The front one is lower, or it would hide the feet of whoever is there.
    const height = isFront ? 0.05 : curbHeight;
    const slab = addThing(plan, [x, height / 2, z]);
    addPart(slab, createBlock(width, height, depth), cel("#a49cae"));
    for (let joint = 0; joint < width / 1.1; joint++) {
      const line = createPanel(0.035, depth);
      const place: Position = [joint * 1.1 - width / 2, height / 2 + 0.004, 0];
      layDown(addDecal(slab, line, flat("#5c5470"), place));
    }
  }
  // Old curbstones all around, each one a bit different.
  const addCurb = (x: number, z: number, isAcross: boolean, height: number) => {
    const color = pick(["#c9bfc4", "#bdb2ba", "#d3cac9"]);
    const long = between(0.8, 0.92);
    const size = isAcross ? ([long, 0.2] as const) : ([0.2, long] as const);
    const stone = createBox(size[0], height, size[1], 0.025);
    addPart(addThing(plan, [x, height / 2, z]), stone, cel(color));
  };
  for (let index = 0; index < Math.ceil(wide / 0.95); index++) {
    const count = Math.ceil(wide / 0.95);
    const x = ((index + 0.5) / count - 0.5) * wide;
    addCurb(x, -halfDepth - 0.11, true, curbHeight + 0.04);
    addCurb(x, halfDepth + 0.11, true, 0.07);
  }
  const count = Math.ceil(deep / 0.95);
  for (let index = 0; index < count; index++) {
    const z = ((index + 0.5) / count - 0.5) * deep;
    for (const side of [-1, 1]) {
      addCurb(side * (halfWidth + 0.11), z, false, curbHeight + 0.04);
    }
  }
}

function buildHouse(
  plan: Object3D,
  { width, wall, timber, shutters, door }: House,
  [x, y, z]: Position,
  index: number,
): void {
  const height = 7;
  const front = addThing(plan, [x, y, z]);
  const body = createBlock(width, height, 0.6);
  addPart(front, body, cel(wall), [0, height / 2, -0.3]);
  const base = createBlock(width, 0.55, 0.12);
  addPart(front, base, cel("#6f6880"), [0, 0.27, 0.05]);
  const beam = cel(timber);
  // The upper floor sticks out, as if it wanted to see what is going on.
  addPart(front, createBlock(width, 0.22, 0.34), beam, [0, 2.75, 0.12]);
  for (const side of [-1, 1]) {
    const post = createBlock(0.17, height - 2.8, 0.14);
    addPart(front, post, beam, [side * (width / 2 - 0.09), 4.9, 0.06]);
    const brace = addPart(front, createBlock(0.14, 1.5, 0.1), beam, [
      side * (width / 2 - 0.45),
      3.45,
      0.05,
    ]);
    brace.rotation.z = side * 0.5;
  }
  const doorX = door * width;
  buildDoor(plan, [x + doorX, y, z + 0.02], shutters, index);
  buildWindow(front, [-doorX * 1.05, 1.55, 0.06], shutters, index);
  buildWindow(front, [-width * 0.24, 4, 0.1], shutters, index + 1);
  buildWindow(front, [width * 0.24, 4, 0.1], shutters, index + 2);
  const { between } = createRandom(index * 13 + 5);
  for (let patch = 0; patch < 5; patch++) {
    const brick = createPanel(between(0.3, 0.5), 0.14);
    const place: Position = [
      between(-width / 2 + 0.3, width / 2 - 0.3),
      between(0.8, 2.4),
      0.012,
    ];
    addDecal(front, brick, flat(timber, { isPulledForward: true }), place);
  }
}

function buildDoor(
  plan: Object3D,
  [x, y, z]: Position,
  color: string,
  index: number,
): void {
  const door = addThing(plan, [x, y, z]);
  addPart(
    door,
    createBox(1.2, 2.2, 0.16, 0.03),
    cel("#e0d6c2"),
    [0, 1.1, 0.02],
  );
  addPart(door, createBox(0.96, 2.05, 0.14, 0.02), cel(color), [0, 1.03, 0.07]);
  for (const [panelX, panelY, high] of [
    [-0.21, 0.55, 0.66],
    [0.21, 0.55, 0.66],
  ] as const) {
    const panel = createBox(0.3, high, 0.05, 0.02);
    addPart(door, panel, cel(palette.darkPlank), [panelX, panelY, 0.15]);
  }
  const light = createPanel(0.62, 0.5);
  addDecal(
    door,
    light,
    flat(index % 2 ? "#3a3450" : palette.windowLight),
    [0, 1.55, 0.145],
  );
  addPart(door, createBall(0.05, 10, 8), cel(palette.acid), [0.36, 1.02, 0.18]);
  const step = createBox(1.35, 0.14, 0.42, 0.03);
  addPart(door, step, cel("#8b8399"), [0, 0.07, 0.26]);
}

/** Every third one is lit, and somebody always forgets to water the flowers. */
function buildWindow(
  front: Thing,
  [x, y, z]: Position,
  color: string,
  index: number,
): void {
  const frame = createBox(0.98, 1.16, 0.1, 0.02);
  addPart(front, frame, cel("#efe4c8"), [x, y, z]);
  const glass = createPanel(0.8, 0.98);
  const light = index % 3 ? "#32405c" : palette.windowLight;
  addDecal(front, glass, flat(light), [x, y, z + 0.055]);
  for (const [wide, high] of [
    [0.05, 0.98],
    [0.8, 0.05],
  ] as const) {
    const bar = createBlock(wide, high, 0.03);
    addPart(front, bar, cel("#efe4c8"), [x, y, z + 0.07]);
  }
  for (const side of [-1, 1]) {
    const shutter = createBox(0.46, 1.16, 0.07, 0.02);
    const part = addPart(front, shutter, cel(color), [
      x + side * 0.74,
      y,
      z + 0.06,
    ]);
    part.rotation.y = -side * 0.35;
    for (const height of [-0.3, 0, 0.3]) {
      const slat = createBlock(0.32, 0.05, 0.03);
      const line = addPart(front, slat, cel(palette.ink), [
        x + side * 0.74,
        y + height,
        z + 0.11,
      ]);
      line.rotation.y = -side * 0.35;
    }
  }
  const box = createBox(0.94, 0.2, 0.26, 0.03);
  addPart(front, box, cel(palette.darkPlank), [x, y - 0.68, z + 0.15]);
  const { between, pick } = createRandom(index * 7 + 3);
  for (let flower = 0; flower < 6; flower++) {
    const place: Position = [
      x + flower * 0.15 - 0.38,
      y - 0.5 + between(0, 0.1),
      z + 0.16,
    ];
    const bloom = createBall(between(0.07, 0.11), 9, 7);
    const paint = pick([palette.red, palette.leaf, palette.acid, palette.leaf]);
    addPart(front, bloom, cel(paint), place);
  }
}

/** A board between two ladders, with paint of everybody running down. */
function buildScaffold(
  plan: Object3D,
  [x, y, z]: Position,
  colors: readonly string[],
): void {
  const scaffold = addThing(plan, [x, y, z]);
  const wood = cel(palette.palePlank);
  for (const side of [-1, 1]) {
    for (const lean of [-1, 1]) {
      const foot = toVector([side * 1.25, 0, lean * 0.36]);
      const top = toVector([side * 1.25, 2.05, lean * 0.05]);
      addRod(scaffold, foot, top, 0.05, wood);
    }
    for (const height of [0.5, 1, 1.5]) {
      const rung = createBlock(0.05, 0.05, 0.62 - height * 0.25);
      addPart(scaffold, rung, wood, [side * 1.25, height, 0]);
    }
  }
  const board = createBox(3.1, 0.09, 0.42, 0.02);
  addPart(scaffold, board, cel(palette.plank), [0, 1.56, 0]);
  colors.slice(0, 3).forEach((color, index) => {
    buildCan(plan, [x + index * 0.85 - 0.85, y + 1.6, z], color, index);
    const run = createCapsule(0.045, 0.24 + index * 0.1, 10);
    addPart(scaffold, run, cel(color), [index * 0.85 - 0.72, 1.45, 0.21]);
  });
}

/** Full cans, stacked as high as their owner could reach. */
function buildStock(
  plan: Object3D,
  [x, y, z]: Position,
  colors: readonly string[],
): void {
  colors.forEach((color, index) => {
    const row = index < Math.ceil(colors.length * 0.6) ? 0 : 1;
    const first = row === 0 ? index : index - Math.ceil(colors.length * 0.6);
    buildCan(
      plan,
      [x + first * 0.46 + row * 0.23, y + row * 0.4, z],
      color,
      index,
    );
  });
  // A roller leans next to them. It is still wet.
  const roller = addThing(plan, [x - 0.62, y, z]);
  const from = toVector([0, 0.02, 0.2]);
  addRod(roller, from, toVector([-0.12, 1.5, -0.2]), 0.03, cel(palette.plank));
  const sleeve = createCylinder(0.09, 0.09, 0.42, 16);
  const color = cel(colors[0] ?? palette.red);
  addPart(roller, sleeve, color, [-0.13, 1.56, -0.2]).rotation.z = Math.PI / 2;
}

function buildCan(
  plan: Object3D,
  place: Position,
  color: string,
  position: number,
): void {
  const can = addThing(plan, place);
  const tin = createCylinder(0.19, 0.19, 0.36, 20);
  addPart(can, tin, cel(palette.steel), [0, 0.18, 0]);
  const label = createCylinder(0.196, 0.196, 0.2, 20);
  const paint = cel("#ffffff", { drawing: drawLabel(color, position) });
  addPart(can, label, paint, [0, 0.18, 0]);
  const lid = createCylinder(0.15, 0.15, 0.03, 20);
  addPart(can, lid, cel(color), [0, 0.37, 0]);
  addPart(
    can,
    createRing(0.18, 0.02, 6),
    cel(palette.steel),
    [0, 0.36, 0],
  ).rotation.x = Math.PI / 2;
}

function drawLabel(color: string, position: number): Drawing {
  return {
    width: 256,
    height: 64,
    draw(context) {
      context.fillStyle = color;
      context.fillRect(0, 0, 256, 64);
      context.fillStyle = "#120d18a0";
      context.scale(0.64, 0.64);
      for (let tile = 0; tile < 4; tile++) {
        context.fill(new Path2D(findPattern(position)));
        context.translate(100, 0);
      }
    },
  };
}

const lamp: readonly FlatPoint[] = [
  [-0.17, 0],
  [0.17, 0],
  [0.24, 0.5],
  [-0.24, 0.5],
];

const brush: readonly NeonTube[] = [
  {
    color: palette.neonYellow,
    isClosed: true,
    points: [
      [-0.12, 0.5],
      [0.12, 0.5],
      [0.1, 0.05],
      [-0.1, 0.05],
    ],
  },
  {
    color: palette.neonBlue,
    isClosed: true,
    points: [
      [-0.26, 0.02],
      [0.26, 0.02],
      [0.2, -0.38],
      [0, -0.5],
      [-0.22, -0.34],
    ],
  },
];

function buildSide(
  plan: Object3D,
  side: number,
  halfWidth: number,
  halfDepth: number,
): void {
  const x = side * (halfWidth + 1.75);
  // The sun comes from the left, so nothing high may stand there.
  const height = side > 0 ? 6 : 2.7;
  const wall = addThing(plan, [x + side * 0.3, 0, -halfDepth / 2 - 0.6]);
  const color = side > 0 ? "#7a4a5c" : "#46707a";
  const slab = createBlock(0.6, height, halfDepth + 1.4);
  addPart(wall, slab, cel(color), [0, height / 2, 0]);
  const arch = createBlock(0.7, 0.3, halfDepth + 1.4);
  addPart(wall, arch, cel("#c9bfc4"), [0, 2.6, 0]);
  const sign = addThing(plan, [
    side * (halfWidth + 1.2),
    3.1,
    -halfDepth * 0.72,
  ]);
  addPart(sign, createBox(1, 1.5, 0.12, 0.05), cel(palette.signboard));
  const shape = { radius: 0.03, segments: 40, sides: 6, tension: 0.4 };
  addNeon(sign, brush, [0, 0, 0.1], shape);
  // A lantern on its post, right where everybody turns around.
  const post = addThing(plan, [side * (halfWidth + 0.62), curbHeight, 0.3]);
  const iron = cel(palette.iron);
  addPart(post, createCylinder(0.05, 0.07, 2.5, 12), iron, [0, 1.25, 0]);
  addPart(post, createCylinder(0.16, 0.2, 0.2, 14), iron, [0, 0.1, 0]);
  const glass = createCylinder(0.24, 0.15, 0.44, 6);
  const light = addPart(post, glass, flat(palette.lampLight), [0, 2.74, 0]);
  light.castShadow = false;
  addPart(post, createCylinder(0.06, 0.3, 0.2, 6), iron, [0, 3.06, 0]);
  const shine = addDecal(
    post,
    createCutout(lamp),
    flat(palette.lampCore),
    [0, 2.5, 0.23],
  );
  shine.scale.setScalar(0.6);
  buildBarrow(plan, side, halfWidth);
}

/** What the owner of the cans came with. */
function buildBarrow(plan: Object3D, side: number, halfWidth: number): void {
  const place: Position = [side * (halfWidth + 1.05), curbHeight, 2.1];
  const barrow = addThing(plan, place, side * 0.3);
  const wood = cel(side > 0 ? palette.teal : palette.rust);
  addPart(barrow, createBox(0.95, 0.4, 1.25, 0.03), wood, [0, 0.62, 0]);
  for (const wheel of [-1, 1]) {
    const tire = createRing(0.33, 0.05, 8, 22);
    const place: Position = [wheel * 0.55, 0.34, 0.1];
    addPart(barrow, tire, cel(palette.ink), place).rotation.y = Math.PI / 2;
    const hub = createCylinder(0.07, 0.07, 0.08, 10);
    addPart(barrow, hub, cel(palette.steel), place).rotation.z = Math.PI / 2;
  }
  const cloth = createBall(0.42, 16, 10);
  const sheet = addPart(barrow, cloth, cel(palette.bone), [0, 0.8, -0.1]);
  sheet.scale.set(1, 0.62, 1.25);
  const stain = addDecal(
    barrow,
    createDisc(0.16, 9),
    flat(side > 0 ? palette.red : palette.acid, { isPulledForward: true }),
    [0.05, 1.075, 0.06],
  );
  layDown(stain);
}

/** Nothing on this line will ever be clean again. */
function buildLaundry(plan: Object3D, halfWidth: number, z: number): void {
  const reach = halfWidth + 1.6;
  const heightAt = (x: number) => 3.5 - 0.42 * (1 - (x / reach) ** 2);
  const points = Array.from({ length: 9 }, (_, index) => {
    const x = ((index / 8) * 2 - 1) * reach;
    return new Vector3(x, heightAt(x), z);
  });
  const shape = { radius: 0.02, segments: 40, sides: 5 };
  addPart(
    addThing(plan),
    createTube(points, shape),
    cel(palette.ink),
  ).castShadow = false;
  const { between, pick } = createRandom(99);
  for (let x = 1.1 - halfWidth; x < halfWidth - 0.6; x += between(1.35, 1.9)) {
    const cloth = pick([shirt, trousers, sheet]);
    const color = pick(["#efe4c8", "#d9cfae", "#8fb6c4", "#e2a7a0"]);
    const piece = addGroup(plan, [x, heightAt(x), z]);
    piece.rotation.z = between(-0.06, 0.06);
    const thing = addThing(piece);
    addPart(thing, createCutout(cloth), cel(color)).castShadow = false;
    for (let stain = 0; stain < 3; stain++) {
      const spot = createDisc(between(0.05, 0.11), 9);
      const paint = flat(pick([palette.red, palette.acid, palette.purple]));
      addDecal(thing, spot, paint, [
        between(-0.2, 0.2),
        -between(0.2, 0.34),
        0.012,
      ]);
    }
    for (const side of [-0.24, 0.24]) {
      const peg = createBlock(0.05, 0.14, 0.05);
      addPart(thing, peg, cel(palette.plank), [side, 0, 0.01]);
    }
  }
}

const shirt: readonly FlatPoint[] = [
  [-0.3, 0],
  [0.3, 0],
  [0.55, -0.26],
  [0.42, -0.4],
  [0.29, -0.27],
  [0.29, -0.86],
  [-0.29, -0.86],
  [-0.29, -0.27],
  [-0.42, -0.4],
  [-0.55, -0.26],
];
const trousers: readonly FlatPoint[] = [
  [-0.28, 0],
  [0.28, 0],
  [0.33, -0.95],
  [0.07, -0.95],
  [0, -0.36],
  [-0.07, -0.95],
  [-0.33, -0.95],
];
const sheet: readonly FlatPoint[] = [
  [-0.5, 0],
  [0.5, 0],
  [0.48, -0.74],
  [-0.5, -0.8],
];
