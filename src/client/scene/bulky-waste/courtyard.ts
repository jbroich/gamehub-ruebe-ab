import { type Object3D, Vector3 } from "three";
import {
  findWindows,
  findYard,
} from "../../../shared/minigames/bulky-waste.ts";
import { sill } from "../../minigames/bulky-waste/flight.ts";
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
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { measureStencil, writeStencil } from "../shapes/stencil.ts";

/** Large enough for whoever throws, and for everything that is not a piano. */
export const windowSize = { width: 1.5, height: 1.55 } as const;
/** So thick are the walls of old houses, and so far behind is the wallpaper. */
const wallDepth = 0.8;

/** A yard where nobody ever comes, except on the evening before the collection. */
export function buildCourtyard(plan: Object3D, figureCount: number): void {
  const { halfWidth, halfDepth } = findYard(figureCount);
  const wallZ = -halfDepth - sill.behind;
  addSunset(plan, { backZ: wallZ - 7, leftX: -halfWidth - 15 });
  buildGround(plan, halfWidth, halfDepth);
  const windows = findWindows(figureCount);
  buildHouse(plan, wallZ, halfWidth, windows);
  for (const [index, x] of windows.entries()) {
    buildRoom(plan, [x, sill.height, wallZ], index);
  }
  buildCellar(plan, [-halfWidth * 0.6, 0, wallZ]);
  buildBins(plan, [halfWidth * 0.46, 0, wallZ + 0.5]);
  buildNotice(plan, [halfWidth * 0.08, 1.3, wallZ + 0.07]);
  buildBicycle(plan, [-halfWidth * 0.26, 0, wallZ + 0.28]);
  buildIvy(plan, halfWidth + 1.7, wallZ);
  buildIvy(plan, -halfWidth - 2.1, wallZ);
  buildLeftPile(plan, -halfWidth - 1.15, halfDepth);
  buildRightPile(plan, halfWidth + 1.15, halfDepth);
}

/** Large slabs, with everything that grows between them. */
function drawSlabs(wide: number, deep: number): Drawing {
  const scale = 100;
  return {
    width: Math.round(wide * scale),
    height: Math.round(deep * scale),
    draw(context) {
      const { between, pick } = createRandom(43);
      context.fillStyle = "#4a4456";
      context.fillRect(0, 0, this.width, this.height);
      const size = 1.18 * scale;
      for (let y = 0; y < this.height; y += size) {
        for (let x = 0; x < this.width; x += size) {
          context.fillStyle = pick([
            "#8d86a0",
            "#857e98",
            "#958ea8",
            "#7f7891",
          ]);
          context.fillRect(x + 3, y + 3, size - 6, size - 6);
          if (between(0, 1) > 0.4) continue;
          context.strokeStyle = "#5f586e";
          context.lineWidth = 3;
          context.beginPath();
          const from = between(0.2, 0.8) * size;
          context.moveTo(x + from, y + 4);
          context.lineTo(x + between(0.2, 0.8) * size, y + size * 0.45);
          context.lineTo(x + between(0.1, 0.9) * size, y + size * 0.8);
          context.stroke();
        }
      }
      context.fillStyle = "#6b9a35";
      for (let weed = 0; weed < 60; weed++) {
        const column = Math.floor(between(0, this.width / size)) * size;
        const y = between(0, this.height);
        context.fillRect(column - 5, y, 4, between(8, 20));
        context.fillRect(column + 1, y + 5, 4, between(6, 16));
      }
      // Somebody played here once, and never got to the end.
      context.strokeStyle = "#efe4c8";
      context.lineWidth = 6;
      const [left, top, box] = [this.width * 0.7, this.height * 0.5, 62];
      for (const [column, row] of [
        [1, 0],
        [0, 1],
        [2, 1],
        [1, 2],
        [1, 3],
      ] as const) {
        context.strokeRect(left + column * box, top + row * box, box, box);
      }
    },
  };
}

function buildGround(
  plan: Object3D,
  halfWidth: number,
  halfDepth: number,
): void {
  layDown(addPart(plan, createPanel(70, 44), cel("#625b72"), [0, -0.02, 6]));
  const [wide, deep] = [2 * halfWidth, 2 * halfDepth];
  const drawing = drawSlabs(wide, deep);
  const slabs = cel("#ffffff", { drawing });
  layDown(addPart(addThing(plan), createPanel(wide, deep), slabs));
  // A low edge of bricks, where the grass is supposed to be.
  const { pick } = createRandom(5);
  const addBrick = (x: number, z: number, isAcross: boolean) => {
    const size = isAcross ? ([0.5, 0.2] as const) : ([0.2, 0.5] as const);
    const brick = createBox(size[0], 0.12, size[1], 0.02);
    const color = pick(["#b8543a", "#a3452f", "#c4634a"]);
    addPart(addThing(plan, [x, 0.05, z]), brick, cel(color));
  };
  const across = Math.round(wide / 0.56);
  for (let index = 0; index < across; index++) {
    const x = ((index + 0.5) / across - 0.5) * wide;
    addBrick(x, -halfDepth - 0.12, true);
    addBrick(x, halfDepth + 0.12, true);
  }
  const along = Math.round(deep / 0.56);
  for (let index = 0; index < along; index++) {
    const z = ((index + 0.5) / along - 0.5) * deep;
    for (const side of [-1, 1]) addBrick(side * (halfWidth + 0.12), z, false);
  }
  const lawn = flat("#55752f", { isPulledForward: true });
  for (const [x, z, long, wideness] of [
    [0, halfDepth + 3.7, 2 * halfWidth + 20, 6.7],
    [-halfWidth - 5.4, 0, 10, deep],
    [halfWidth + 5.4, 0, 10, deep],
  ] as const) {
    layDown(addDecal(plan, createPanel(long, wideness), lawn, [x, 0.004, z]));
  }
  const { between } = createRandom(8);
  for (let tuft = 0; tuft < 90; tuft++) {
    const grass = createCapsule(0.03, between(0.06, 0.16), 6);
    const place: Position = [
      between(-halfWidth - 4, halfWidth + 4),
      0.06,
      halfDepth + between(0.45, 3.4),
    ];
    const color = tuft % 3 ? "#6b9a35" : "#86b04a";
    addPart(plan, grass, cel(color), place).rotation.z = between(-0.4, 0.4);
  }
}

/** With real holes for the windows, so that nobody is stuck in a wall. */
function buildHouse(
  plan: Object3D,
  wallZ: number,
  halfWidth: number,
  windows: readonly number[],
): void {
  const wall = addThing(plan, [0, 0, wallZ - wallDepth / 2]);
  const wide = 2 * halfWidth + 34;
  const plaster = cel("#a5543c");
  const { width, height } = windowSize;
  const lintel = sill.height + height;
  const addWall = (left: number, right: number, low: number, high: number) => {
    const block = createBlock(right - left, high - low, wallDepth);
    addPart(wall, block, plaster, [(left + right) / 2, (low + high) / 2, 0]);
  };
  addWall(-wide / 2, wide / 2, 0, sill.height);
  addWall(-wide / 2, wide / 2, lintel, 9);
  let left = -wide / 2;
  for (const x of windows) {
    addWall(left, x - width / 2, sill.height, lintel);
    left = x + width / 2;
  }
  addWall(left, wide / 2, sill.height, lintel);
  addPart(wall, createBlock(wide, 0.55, 0.95), cel("#5d5468"), [0, 0.27, 0]);
  addPart(wall, createBlock(wide, 0.2, 0.96), cel("#d9b45c"), [0, 2.16, 0]);
  const { between, pick } = createRandom(23);
  for (let brick = 0; brick < 130; brick++) {
    const stone = createPanel(between(0.34, 0.5), 0.16);
    const color = pick(["#8f452f", "#b8654a", "#7f3c2a"]);
    const y = 0.7 + Math.round(between(0, 34)) * 0.19;
    const x = between(-wide / 2, wide / 2);
    const isAtWindow =
      y > sill.height - 0.2 &&
      y < lintel + 0.2 &&
      windows.some((middle) => Math.abs(x - middle) < width / 2 + 0.35);
    if (Math.abs(y - 2.16) < 0.2 || isAtWindow) continue;
    addDecal(wall, stone, cel(color), [x, y, 0.405]);
  }
  for (const x of [-halfWidth - 0.75, halfWidth + 0.75]) {
    const pipe = addThing(plan, [x, 0, wallZ + 0.12]);
    const zinc = cel(palette.steel);
    addPart(pipe, createCylinder(0.09, 0.09, 7, 12), zinc, [0, 3.6, 0]);
    for (const y of [0.9, 2.9, 4.6]) {
      addPart(pipe, createCylinder(0.13, 0.13, 0.1, 12), zinc, [0, y, 0]);
    }
  }
}

const curtains = ["#c9402a", "#2f7f92", "#8a5aa8"] as const;

/** The light in there is warm. Nothing good will come of it. */
function buildRoom(plan: Object3D, [x, y, z]: Position, index: number): void {
  const { width, height } = windowSize;
  const room = addThing(plan, [x, y, z]);
  const light = createPanel(width + 0.8, height + 0.6);
  const paint = flat(index % 2 ? "#ffb84a" : palette.windowLight);
  addDecal(room, light, paint, [0, height / 2, -wallDepth - 0.02]);
  const curtain = cel(curtains[index % 3] ?? "");
  for (const side of [-1, 1]) {
    const cloth = createBox(0.2, height, 0.07, 0.03);
    const place: Position = [side * (width / 2 - 0.1), height / 2, -0.62];
    addPart(room, cloth, curtain, place);
  }
  const board = createBox(width + 0.35, 0.13, 0.42, 0.03);
  addPart(room, board, cel("#c9bfc4"), [0, -0.06, 0.12]);
}

const wood = "#efe4c8";

/** Half of the window, with its hinges at the origin. */
function addWing(parent: Object3D, side: number): void {
  const { width, height } = windowSize;
  const middle = side * (width / 4);
  const pane = createBox(width / 2, height, 0.05, 0.01);
  addPart(parent, pane, cel(wood), [middle, height / 2, 0]);
  for (const row of [0.27, 0.73]) {
    const glass = createPanel(width / 2 - 0.18, height * 0.38);
    const place: Position = [middle, height * row, 0.03];
    addDecal(parent, glass, flat("#5f8fa8"), place);
  }
}

/** Everything that a piano takes along. Its origin is the middle of the sill. */
export function buildFrame(piece: Thing): void {
  const { width, height } = windowSize;
  for (const side of [-1, 1]) {
    const post = createBlock(0.12, height + 0.2, 0.16);
    const place: Position = [side * (width / 2 + 0.04), height / 2, 0.06];
    addPart(piece, post, cel(wood), place);
    // Both wings stand wide open.
    const wing = addGroup(piece, [side * (width / 2 + 0.08), 0, 0.12]);
    wing.rotation.y = side * -0.95;
    addWing(wing, side);
  }
  const top = createBlock(width + 0.2, 0.14, 0.18);
  addPart(piece, top, cel(wood), [0, height + 0.06, 0.06]);
}

/** What is left of it afterwards. The landlord does not know yet. */
export function buildWreck(piece: Thing): void {
  const { width, height } = windowSize;
  const hole = flat("#3a1f22");
  const edges: readonly (readonly FlatPoint[])[] = [
    [
      [-width / 2, -0.1],
      [-width / 2 - 0.3, 0.12],
      [-width / 2 - 0.18, 0.5],
      [-width / 2 - 0.42, 0.78],
      [-width / 2 - 0.22, 1.12],
      [-width / 2 - 0.34, 1.5],
      [-width / 2, height + 0.16],
    ],
    [
      [width / 2, height + 0.2],
      [width / 2 + 0.26, 1.42],
      [width / 2 + 0.16, 1.08],
      [width / 2 + 0.4, 0.8],
      [width / 2 + 0.2, 0.42],
      [width / 2 + 0.32, 0.1],
      [width / 2, -0.1],
    ],
    [
      [-width / 2, height],
      [-0.48, height + 0.32],
      [-0.2, height + 0.18],
      [0.16, height + 0.4],
      [0.5, height + 0.2],
      [width / 2, height],
    ],
  ];
  for (const edge of edges) {
    addDecal(piece, createCutout(edge), hole, [0, 0, 0.02]);
  }
  // One wing still holds on to its last hinge.
  const wing = addGroup(piece, [width / 2 + 0.16, 0.1, 0.12]);
  wing.rotation.set(0, -0.5, -0.5);
  wing.scale.set(1, 0.72, 1);
  addWing(wing, 1);
  const post = createBlock(0.12, height * 0.72, 0.14);
  const crooked = addPart(piece, post, cel(wood), [
    -width / 2 - 0.1,
    0.42,
    0.1,
  ]);
  crooked.rotation.z = 0.42;
  const beam = createBlock(width * 0.8, 0.13, 0.14);
  const loose = addPart(piece, beam, cel(wood), [0.18, height + 0.04, 0.1]);
  loose.rotation.z = -0.24;
  for (const [x, y, turn] of [
    [-0.62, 0.08, 0.3],
    [0.55, 0.07, -0.4],
    [0.3, 0.06, 0.1],
  ] as const) {
    const brick = createBox(0.3, 0.13, 0.18, 0.02);
    addPart(piece, brick, cel("#c4634a"), [x, y, 0.2]).rotation.y = turn;
  }
}

function buildCellar(plan: Object3D, [x, y, z]: Position): void {
  const door = addThing(plan, [x, y, z]);
  door.scale.y = 0.86;
  addPart(door, createBox(1.5, 2.15, 0.2, 0.03), cel("#5d5468"), [0, 1.07, 0]);
  const wood = cel(palette.darkTeal);
  for (let board = 0; board < 5; board++) {
    const plank = createBox(0.23, 1.92, 0.08, 0.01);
    addPart(door, plank, wood, [board * 0.245 - 0.49, 0.97, 0.12]);
  }
  for (const height of [0.45, 1.5]) {
    const bar = createBlock(1.2, 0.12, 0.05);
    addPart(door, bar, cel(palette.iron), [0, height, 0.18]);
  }
  addPart(door, createBall(0.06, 10, 8), cel(palette.acid), [0.42, 1, 0.2]);
  const lamp = createBall(0.15, 12, 8);
  addPart(door, lamp, flat(palette.lampCore), [0, 2.32, 0.18]);
}

/** Has been leaning here since its owner found the stairs too steep. */
function buildBicycle(plan: Object3D, [x, y, z]: Position): void {
  const bicycle = addThing(plan, [x, y, z]);
  bicycle.rotation.x = -0.14;
  const rubber = cel(palette.rubber);
  for (const side of [-0.52, 0.52]) {
    const place: Position = [side, 0.4, 0];
    addPart(bicycle, createRing(0.36, 0.035, 8, 26), rubber, place);
    for (let spoke = 0; spoke < 3; spoke++) {
      const rod = createBlock(0.015, 0.68, 0.015);
      const part = addPart(bicycle, rod, cel(palette.steel), place);
      part.rotation.z = (spoke * Math.PI) / 3;
    }
  }
  const frame = cel(palette.teal);
  for (const [fromX, fromY, toX, toY] of [
    [-0.52, 0.4, -0.18, 0.86],
    [-0.52, 0.4, -0.02, 0.36],
    [-0.02, 0.36, -0.2, 0.94],
    [-0.02, 0.36, 0.4, 0.86],
    [-0.18, 0.84, 0.4, 0.88],
    [0.52, 0.4, 0.36, 1.06],
  ] as const) {
    const [from, to] = [toVector([fromX, fromY, 0]), toVector([toX, toY, 0])];
    addRod(bicycle, from, to, 0.032, frame);
  }
  const saddle = createCapsule(0.07, 0.16, 10);
  const seat = addPart(bicycle, saddle, cel(palette.ink), [-0.22, 0.98, 0]);
  seat.rotation.z = Math.PI / 2;
  const handle = createCylinder(0.03, 0.03, 0.5, 8);
  const bar = addPart(bicycle, handle, cel(palette.steel), [0.34, 1.07, 0]);
  bar.rotation.x = Math.PI / 2;
}

/** Holds the house together, says the owner. */
function buildIvy(plan: Object3D, x: number, wallZ: number): void {
  const ivy = addThing(plan, [x, 0, wallZ + 0.08]);
  const { between, pick } = createRandom(Math.round(90 + x));
  for (let leaf = 0; leaf < 70; leaf++) {
    const height = between(0, 1) ** 1.4 * 4.6;
    const reach = 0.95 * (1 - height / 6);
    const place: Position = [between(-reach, reach), height, between(0, 0.16)];
    const size = between(0.13, 0.25);
    const color = pick(["#4c7a28", "#6b9a35", "#3d6622"]);
    addPart(ivy, createBall(size, 8, 6), cel(color), place).scale.z = 0.5;
  }
}

/** All of them are full, so everything else has to go out of the window. */
function buildBins(plan: Object3D, [x, y, z]: Position): void {
  for (const [index, color] of ["#4a6a8a", "#5f8f4a", "#c48a2a"].entries()) {
    const bin = addThing(plan, [x + index * 1.02, y, z]);
    const body = createBox(0.86, 1.05, 0.72, 0.06);
    addPart(bin, body, cel(color), [0, 0.62, 0]);
    const lid = createBox(0.92, 0.12, 0.8, 0.04);
    const top = addPart(bin, lid, cel(color), [0, 1.27, -0.05]);
    top.rotation.x = -0.34;
    for (const [sackX, size] of [
      [-0.18, 0.22],
      [0.17, 0.25],
    ] as const) {
      const sack = createBall(size, 12, 8);
      addPart(bin, sack, cel("#2f2a3a"), [sackX, 1.2, 0.12]);
    }
    for (const side of [-0.32, 0.32]) {
      const wheel = createCylinder(0.11, 0.11, 0.1, 14);
      const place: Position = [side, 0.11, 0.3];
      addPart(bin, wheel, cel(palette.ink), place).rotation.x = Math.PI / 2;
    }
  }
}

function buildNotice(plan: Object3D, [x, y, z]: Position): void {
  const words = ["ALLES MUSS", "RAUS"] as const;
  const drawing: Drawing = {
    width: 640,
    height: 300,
    draw(context) {
      context.fillStyle = "#efe4c8";
      context.fillRect(0, 0, 640, 300);
      context.fillStyle = "#c9402a";
      context.fillRect(0, 0, 640, 150);
      for (const [row, word] of words.entries()) {
        const height = Math.min(74, (74 * 560) / measureStencil(word, 74));
        context.strokeStyle = row ? palette.ink : "#fff4dc";
        writeStencil(context, word, { x: 320, y: 40 + row * 148, height });
      }
    },
  };
  const board = addThing(plan, [x, y, z]);
  board.rotation.z = -0.05;
  addPart(board, createBox(1.9, 0.98, 0.06, 0.02), cel(palette.darkPlank));
  const paper = createPanel(1.76, 0.84);
  addDecal(board, paper, cel("#ffffff", { drawing }), [0, 0, 0.034]);
}

/** Those who live on the ground floor simply carried their things outside. */
function buildLeftPile(plan: Object3D, x: number, halfDepth: number): void {
  const sofa = addThing(plan, [x - 0.1, 0, -halfDepth * 0.35], 1.2);
  const cloth = cel("#8a5aa8");
  addPart(sofa, createBox(2.1, 0.42, 0.95, 0.09), cloth, [0, 0.36, 0]);
  addPart(sofa, createBox(2.1, 0.95, 0.32, 0.09), cloth, [0, 0.72, -0.42]);
  for (const side of [-1, 1]) {
    const arm = createBox(0.3, 0.72, 1, 0.09);
    addPart(sofa, arm, cel("#74408f"), [side * 1.02, 0.5, 0]);
    const cushion = createBox(0.8, 0.2, 0.74, 0.08);
    addPart(sofa, cushion, cel("#a378c0"), [side * 0.43, 0.62, 0.08]);
  }
  const spring = createRing(0.1, 0.02, 5, 14);
  for (let turn = 0; turn < 4; turn++) {
    const place: Position = [0.42, 0.78 + turn * 0.07, 0.1];
    addPart(sofa, spring, cel(palette.steel), place).rotation.x = 1.45;
  }
  const set = addThing(plan, [x - 0.05, 0, halfDepth * 0.42], 0.5);
  addPart(set, createBox(1.1, 0.85, 0.7, 0.07), cel("#7d5226"), [0, 0.5, 0]);
  addPart(
    set,
    createBox(0.72, 0.6, 0.06, 0.05),
    cel("#2a3a44"),
    [-0.12, 0.52, 0.35],
  );
  for (const knob of [0.3, 0.52, 0.72]) {
    const dial = createCylinder(0.05, 0.05, 0.06, 10);
    const place: Position = [0.42, knob, 0.37];
    addPart(set, dial, cel(palette.bone), place).rotation.x = Math.PI / 2;
  }
  for (const lean of [-1, 1]) {
    const from = toVector([0, 0.92, 0]);
    const to = toVector([lean * 0.42, 1.6, -0.05]);
    addRod(set, from, to, 0.018, cel(palette.steel));
  }
}

function buildRightPile(plan: Object3D, x: number, halfDepth: number): void {
  const mattress = addThing(plan, [x + 0.35, 0, -halfDepth * 0.5], -1.1);
  const soft = addPart(
    mattress,
    createBox(1.5, 2.1, 0.32, 0.1),
    cel("#e8dcc0"),
    [0, 1.02, 0],
  );
  soft.rotation.x = -0.2;
  for (const stripe of [-0.5, -0.17, 0.17, 0.5]) {
    const line = createPanel(0.09, 1.9);
    const part = addDecal(mattress, line, flat("#7fb0d0"), [
      stripe,
      1.05,
      0.17,
    ]);
    part.rotation.x = -0.2;
  }
  const chairs = addThing(plan, [x + 0.05, 0, halfDepth * 0.35], -0.7);
  for (let chair = 0; chair < 3; chair++) {
    const y = chair * 0.34;
    const color = cel(["#d9641a", "#2f7f92", "#c9402a"][chair] ?? "");
    addPart(chairs, createBox(0.72, 0.08, 0.66, 0.02), color, [0, 0.52 + y, 0]);
    const back = createBox(0.72, 0.5, 0.07, 0.02);
    addPart(chairs, back, color, [0, 0.86 + y, -0.32]).rotation.x = -0.12;
  }
  for (const legX of [-0.3, 0.3]) {
    for (const legZ of [-0.27, 0.27]) {
      const leg = createCylinder(0.035, 0.035, 0.52, 8);
      addPart(chairs, leg, cel(palette.steel), [legX, 0.26, legZ]);
    }
  }
  const tire = addThing(plan, [x - 0.1, 0.16, halfDepth * 0.86]);
  addPart(
    tire,
    createRing(0.42, 0.16, 10, 24),
    cel(palette.rubber),
  ).rotation.x = Math.PI / 2;
  const puddle = createDisc(0.3, 18);
  layDown(addPart(tire, puddle, cel("#5a7a96"), [0, 0.02, 0]));
}

const skins = [
  "#e0a04a",
  "#cfdc8c",
  "#e5806a",
  "#b98ad6",
  "#f0d8a0",
  "#8fc4a0",
];
const shirts = [
  "#efe4c8",
  "#2f7f92",
  "#f4d01c",
  "#efe4c8",
  "#c9402a",
  "#27506a",
];
/** Where the arms begin, above the hips. */
export const shoulders = { up: 0.68, apart: 0.36 } as const;
const armLength = 0.72;

/**
 * Whoever throws has had it with whatever they throw. Begins at the hips. Flat
 * paint, because below a piano it is too dark to see a face.
 */
export function buildNeighbor(piece: Thing, index: number): void {
  const face = flat(skins[index % skins.length] ?? "");
  const cloth = flat(shirts[index % shirts.length] ?? "");
  addPart(piece, createCapsule(0.34, 0.42, 16), cloth, [0, 0.34, 0]);
  const belt = createCylinder(0.35, 0.35, 0.1, 18);
  addPart(piece, belt, cel(palette.darkPlank), [0, 0.1, 0]);
  addPart(piece, createBall(0.3, 18, 12), face, [0, 1, 0.05]).scale.y = 1.12;
  addPart(piece, createBall(0.1, 10, 8), face, [0, 0.97, 0.37]);
  for (const side of [-1, 1]) {
    const eye = createDisc(0.065, 12);
    addDecal(piece, eye, flat("#fff6dc"), [side * 0.11, 1.1, 0.35]);
    const pupil = createDisc(0.03, 10);
    addDecal(piece, pupil, flat(palette.ink), [side * 0.1, 1.09, 0.36]);
    // Nobody up there is in a good mood.
    const brow = createBlock(0.18, 0.06, 0.05);
    addPart(piece, brow, cel(palette.ink), [
      side * 0.12,
      1.2,
      0.33,
    ]).rotation.z = side * 0.42;
  }
  const mouth = createPanel(0.2, 0.1);
  addDecal(piece, mouth, flat(palette.ink), [0, 0.82, 0.34]);
  if (index % 2 === 0) {
    // In curlers, because tomorrow is Tuesday.
    for (const x of [-0.2, 0, 0.2]) {
      const curler = createCylinder(0.09, 0.09, 0.19, 10);
      const place: Position = [x, 1.32 - Math.abs(x) * 0.4, 0.04];
      addPart(piece, curler, cel("#f0a0b8"), place).rotation.z = Math.PI / 2;
    }
  } else {
    const cap = createCylinder(0.05, 0.31, 0.36, 14);
    addPart(piece, cap, cel("#7fb0d0"), [0.05, 1.4, 0]).rotation.z = -0.25;
    addPart(piece, createBall(0.09, 10, 8), cel(palette.bone), [0.14, 1.6, 0]);
  }
}

/** Both arms, straight up from the shoulders, with the palms on top. */
export function buildArms(piece: Thing, index: number): void {
  const face = flat(skins[index % skins.length] ?? "");
  const cloth = flat(shirts[index % shirts.length] ?? "");
  for (const side of [-1, 1]) {
    const shoulder = new Vector3(side * shoulders.apart, 0, 0);
    const hand = new Vector3(side * (shoulders.apart + 0.1), armLength, 0);
    const elbow = shoulder.clone().lerp(hand, 0.4);
    addPart(piece, createBall(0.14, 10, 8), cloth, shoulder.toArray());
    addRod(piece, shoulder, elbow, [0.13, 0.12], cloth);
    addRod(piece, elbow, hand, 0.085, face);
    addPart(piece, createBall(0.14, 12, 8), face, hand.toArray()).scale.y = 0.7;
  }
}
