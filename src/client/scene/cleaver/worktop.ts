import { type Object3D, Vector3 } from "three";
import { type BoardPlan, cleaver } from "../../../shared/minigames/cleaver.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { wallZ, worktopY } from "./measures.ts";

const { safeWidth, hangingY } = cleaver;

const grain: Drawing = {
  width: 2048,
  height: 1024,
  draw(context) {
    const { width, height } = this;
    const { between, pick } = createRandom(8);
    const planks = 6;
    for (let plank = 0; plank < planks; plank++) {
      context.fillStyle = plank % 2 ? "#d9a45c" : "#cf9850";
      const top = (plank * height) / planks;
      context.fillRect(0, top, width, height / planks + 1);
    }
    context.lineCap = "round";
    for (let line = 0; line < 90; line++) {
      context.strokeStyle = pick(["#b97f3c", "#c18a45", "#e3b26c"]);
      context.lineWidth = between(3, 8);
      const y = between(0, height);
      const x = between(-100, width);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + between(80, 420), y + between(-5, 5));
      context.stroke();
    }
    context.strokeStyle = "#9a6428";
    context.lineWidth = 6;
    for (let plank = 1; plank < planks; plank++) {
      const y = (plank * height) / planks;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
  },
};

const towel: Drawing = {
  width: 256,
  height: 1024,
  draw(context) {
    const { width, height } = this;
    context.fillStyle = "#efe4c8";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#e5341c99";
    const size = 64;
    for (let x = 0; x < width; x += 2 * size)
      context.fillRect(x, 0, size, height);
    for (let y = 0; y < height; y += 2 * size)
      context.fillRect(0, y, width, size);
  },
};

const wallTiles: Drawing = {
  width: 2048,
  height: 1024,
  draw(context) {
    const { width, height } = this;
    const { between, pick } = createRandom(21);
    context.fillStyle = "#7a3f52";
    context.fillRect(0, 0, width, height);
    const size = 256;
    for (let x = 0; x < width; x += size) {
      for (let y = 0; y < height; y += size) {
        context.fillStyle = pick(["#8a4a5e", "#93506a", "#824558"]);
        context.fillRect(x + 5, y + 5, size - 10, size - 10);
      }
    }
    context.fillStyle = "#6b3448";
    for (let drop = 0; drop < 16; drop++) {
      context.beginPath();
      context.arc(between(0, width), between(0, height), between(6, 22), 0, 7);
      context.fill();
    }
  },
};

/** A kitchen for giants. Nothing in here moves, except what falls on it. */
export function buildWorktop(
  kitchen: Object3D,
  plan: BoardPlan,
  leaderCount: number,
): void {
  const top = createPanel(70, 34);
  const steel = cel("#5f8088");
  layDown(addPart(kitchen, top, steel, [0, worktopY, 3]));
  const wall = createPanel(60, 30);
  const tiles = cel("#ffffff", { drawing: wallTiles });
  addPart(kitchen, wall, tiles, [0, worktopY + 15, wallZ]);
  const { between } = createRandom(4);
  for (let shine = 0; shine < 20; shine++) {
    const size = between(0.8, 2.6);
    const streak: FlatPoint[] = [
      [0, 0],
      [size, 0],
      [size * 0.8, 0.1],
      [-size * 0.2, 0.1],
    ];
    const place = [between(-11, 9), worktopY + 0.005, between(-5, 7)] as const;
    layDown(addDecal(kitchen, streakOf(streak), cel("#7c9da3"), place));
  }
  addBoard(kitchen, plan);
  addSalt(kitchen, [-plan.halfWidth - 3, worktopY, -4.4]);
  addPepperMill(kitchen, [plan.halfWidth + 3.1, worktopY, -4.9]);
  addCheese(kitchen, plan);
  addLemon(kitchen, [-4.6, worktopY, -5.6], 0.5);
  addLemon(kitchen, [-2.3, worktopY, -6], -0.4);
  addJar(kitchen, [4.6, worktopY, -6]);
  for (let rail = 0; rail < leaderCount; rail++) addRail(kitchen, plan, rail);
}

const streakOf = (corners: readonly FlatPoint[]) => createSlab(corners, 0.001);

function addBoard(
  kitchen: Object3D,
  { halfWidth, halfDepth, homeX, flagX }: BoardPlan,
): void {
  const board = addThing(kitchen);
  const [width, depth] = [2 * halfWidth + 0.7, 2 * halfDepth + 0.7];
  const body = createBox(width, 0.55, depth, 0.12);
  addPart(board, body, cel("#b97f3c"), [0, -0.3, 0]);
  const face = createPanel(width - 0.24, depth - 0.24);
  const wood = cel("#ffffff", { drawing: grain });
  layDown(addPart(board, face, wood, [0, 0, 0]));
  // Something to hang it up, for whoever is that strong.
  const hole = createDisc(0.3, 26);
  const holePlace = [halfWidth - 0.05, 0.004, halfDepth - 0.25] as const;
  layDown(addDecal(board, hole, cel("#5a3a1c"), holePlace));
  const cloth = createPanel(safeWidth + 0.28, 2 * halfDepth + 0.5);
  const checkered = cel("#ffffff", { drawing: towel });
  const clothPlace = [homeX - safeWidth / 2 - 0.12, 0.006, 0] as const;
  layDown(addDecal(board, cloth, checkered, clothPlace));
  for (const [x, color] of [
    [homeX, palette.red],
    [flagX, palette.acid],
  ] as const) {
    const line = createPanel(0.09, 2 * halfDepth + 0.45);
    layDown(addDecal(board, line, flat(color), [x, 0.008, 0]));
  }
}

/** On the right, everything is worth the way. */
function addCheese(kitchen: Object3D, { halfWidth }: BoardPlan): void {
  const cheese = addThing(kitchen, [halfWidth + 1.75, worktopY, 0]);
  const wedge: FlatPoint[] = [
    [-1.15, 0],
    [1.5, 0],
    [1.5, 1.7],
  ];
  const yellow = cel("#f4c22a");
  const slab = addPart(cheese, createSlab(wedge, 3.6), yellow, [0, 0, -1.8]);
  slab.castShadow = true;
  for (const [x, y, size] of [
    [0.9, 0.5, 0.2],
    [1.15, 1.05, 0.13],
    [0.3, 0.42, 0.15],
    [-0.25, 0.2, 0.1],
  ] as const) {
    addDecal(cheese, createDisc(size, 20), cel("#b9801a"), [x, y, 1.81]);
  }
  for (let flag = 0; flag < 6; flag++) {
    const z = -1.45 + flag * 0.58;
    const x = -0.35 + ((flag * 3) % 4) * 0.36;
    addFlag(cheese, [x, 0.45 + (x + 0.35) * 0.64, z], (flag % 3) * 0.3 - 0.3);
  }
}

/** A toothpick with a bit of paper on it. */
export function addFlag(
  parent: Object3D,
  [x, y, z]: Position,
  turn: number,
): void {
  const flag = addThing(parent, [x, y, z], turn);
  buildFlag(flag);
}

export function buildFlag(flag: Object3D): void {
  const pick = createCylinder(0.03, 0.02, 1.15, 8);
  addPart(flag, pick, cel("#e8cf9a"), [0, 0.5, 0]);
  const paper: FlatPoint[] = [
    [0, 0],
    [0.62, 0.05],
    [0.48, 0.21],
    [0.62, 0.38],
    [0, 0.42],
  ];
  const slab = createSlab(paper, 0.03);
  addPart(flag, slab, cel(palette.red), [0, 0.64, -0.015]);
  const stripe = createPanel(0.52, 0.12);
  addDecal(flag, stripe, cel(palette.bone), [0.26, 0.85, 0.02]);
}

function addSalt(kitchen: Object3D, place: Position): void {
  const salt = addThing(kitchen, place);
  addPart(
    salt,
    createCylinder(0.95, 1.25, 3.3, 10),
    cel("#cfe0dd"),
    [0, 1.65, 0],
  );
  addPart(
    salt,
    createCylinder(0.86, 1.12, 1.9, 10),
    cel(palette.bone),
    [0, 1.05, 0.02],
  );
  addPart(salt, createCylinder(1, 1, 0.3, 26), cel(palette.steel), [0, 3.4, 0]);
  const cap = addPart(
    salt,
    createBall(0.98, 26, 14),
    cel(palette.steel),
    [0, 3.5, 0],
  );
  cap.scale.y = 0.62;
  for (let hole = 0; hole < 5; hole++) {
    const angle = (hole / 5) * 2 * Math.PI;
    const dot = createBall(0.07, 8, 6);
    addPart(salt, dot, cel(palette.ink), [
      Math.sin(angle) * 0.42,
      4.04,
      Math.cos(angle) * 0.42,
    ]);
  }
}

function addPepperMill(kitchen: Object3D, place: Position): void {
  const mill = addThing(kitchen, place);
  const wood = cel("#6b2f22");
  const dark = cel("#4a1f18");
  for (const [y, top, bottom, height, paint] of [
    [0.35, 1.05, 1.15, 0.7, wood],
    [1.15, 0.72, 1.02, 0.9, wood],
    [2.3, 0.86, 0.7, 1.4, wood],
    [3.1, 0.9, 0.9, 0.2, dark],
    [3.6, 0.6, 0.86, 0.8, wood],
  ] as const) {
    addPart(mill, createCylinder(top, bottom, height, 28), paint, [0, y, 0]);
  }
  addPart(mill, createBall(0.62, 22, 14), wood, [0, 4.35, 0]);
  addPart(mill, createBall(0.16, 12, 8), cel(palette.acid), [0, 5, 0]);
}

/** Cut a while ago. It has no face, and nobody knew it. */
function addLemon(kitchen: Object3D, place: Position, turn: number): void {
  const lemon = addThing(kitchen, place, turn);
  const peel = createCylinder(1, 1, 0.4, 34);
  const part = addPart(lemon, peel, cel("#f0b81c"), [0, 0.98, 0]);
  part.rotation.x = Math.PI / 2 - 0.12;
  const flesh = addThing(lemon, [0, 0.98 + 0.02, 0.21]);
  flesh.rotation.x = -0.12;
  addDecal(flesh, createDisc(0.9, 34), cel("#fbf0c0"));
  for (let slice = 0; slice < 8; slice++) {
    const from = (slice / 8) * 2 * Math.PI + 0.07;
    const to = ((slice + 1) / 8) * 2 * Math.PI - 0.07;
    const wedge: FlatPoint[] = [
      [Math.cos((from + to) / 2) * 0.1, Math.sin((from + to) / 2) * 0.1],
      [Math.cos(from) * 0.8, Math.sin(from) * 0.8],
      [Math.cos((from + to) / 2) * 0.84, Math.sin((from + to) / 2) * 0.84],
      [Math.cos(to) * 0.8, Math.sin(to) * 0.8],
    ];
    addDecal(flesh, streakOf(wedge), cel("#f7d23a"), [0, 0, 0.006]);
  }
}

function addJar(kitchen: Object3D, place: Position): void {
  const jar = addThing(kitchen, place);
  addPart(
    jar,
    createCylinder(1.25, 1.25, 2.7, 30),
    cel("#2f7f92"),
    [0, 1.35, 0],
  );
  addPart(
    jar,
    createCylinder(1.28, 1.28, 1.2, 30),
    cel(palette.bone),
    [0, 1.35, 0],
  );
  addPart(
    jar,
    createCylinder(1.32, 1.32, 0.4, 30),
    cel(palette.red),
    [0, 2.85, 0],
  );
  const ring = createRing(0.42, 0.07, 6, 24);
  addPart(jar, ring, cel("#c9402a"), [0, 1.35, 1.27]).scale.z = 0.3;
}

/** The cleavers run on it from one end of the board to the other. */
function addRail(
  kitchen: Object3D,
  { halfDepth }: BoardPlan,
  rail: number,
): void {
  const z = -halfDepth - 1.7 - rail * 0.7;
  const y = hangingY + 3.7;
  const from = new Vector3(-13, y, z);
  const to = new Vector3(13, y, z);
  addRod(kitchen, from, to, 0.14, cel(palette.iron));
}
