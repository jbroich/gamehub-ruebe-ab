import type { Object3D } from "three";
import {
  findWindows,
  findYard,
} from "../../../shared/minigames/bulky-waste.ts";
import { sill } from "../../minigames/bulky-waste/flight.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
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
  createCylinder,
  createDisc,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { measureStencil, writeStencil } from "../shapes/stencil.ts";

export const windowSize = { width: 1.25, height: 1.35 } as const;

/** A yard where nobody ever comes, except on the evening before the collection. */
export function buildCourtyard(plan: Object3D, figureCount: number): void {
  const { halfWidth, halfDepth } = findYard(figureCount);
  const wallZ = -halfDepth - sill.behind;
  addSunset(plan, { backZ: wallZ - 7, leftX: -halfWidth - 15 });
  buildGround(plan, halfWidth, halfDepth);
  buildHouse(plan, wallZ, halfWidth);
  for (const [index, x] of findWindows(figureCount).entries()) {
    buildWindow(plan, [x, sill.height, wallZ], index);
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

function buildHouse(plan: Object3D, wallZ: number, halfWidth: number): void {
  const wall = addThing(plan, [0, 0, wallZ - 0.4]);
  const wide = 2 * halfWidth + 34;
  addPart(wall, createBlock(wide, 9, 0.8), cel("#a5543c"), [0, 4.5, 0]);
  addPart(wall, createBlock(wide, 0.55, 0.95), cel("#5d5468"), [0, 0.27, 0]);
  addPart(wall, createBlock(wide, 0.2, 0.96), cel("#d9b45c"), [0, 2.16, 0]);
  const { between, pick } = createRandom(23);
  for (let brick = 0; brick < 130; brick++) {
    const stone = createPanel(between(0.34, 0.5), 0.16);
    const color = pick(["#8f452f", "#b8654a", "#7f3c2a"]);
    const y = 0.7 + Math.round(between(0, 34)) * 0.19;
    if (Math.abs(y - 2.16) < 0.2) continue;
    addDecal(wall, stone, cel(color), [between(-wide / 2, wide / 2), y, 0.405]);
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

/** Wide open, and the light behind it is warm. Nothing good will come of it. */
function buildWindow(plan: Object3D, [x, y, z]: Position, index: number): void {
  const { width, height } = windowSize;
  const light = createPanel(width, height);
  const paint = flat(index % 2 ? "#ffb84a" : palette.windowLight);
  addDecal(plan, light, paint, [x, y + height / 2, z + 0.012]);
  const frame = addThing(plan, [x, y, z]);
  const wood = cel("#efe4c8");
  for (const side of [-1, 1]) {
    const post = createBlock(0.12, height + 0.2, 0.16);
    addPart(frame, post, wood, [side * (width / 2 + 0.04), height / 2, 0.06]);
    // Both wings stand wide open.
    const wing = addThing(plan, [x + side * (width / 2 + 0.1), y, z + 0.1]);
    wing.rotation.y = side * 0.5;
    const middle = side * (width / 4 + 0.02);
    const pane = createBox(width / 2, height, 0.05, 0.01);
    addPart(wing, pane, wood, [middle, height / 2, 0]);
    for (const row of [0.27, 0.73]) {
      const glass = createPanel(width / 2 - 0.16, height * 0.4);
      const place: Position = [middle, height * row, 0.03];
      addDecal(wing, glass, flat("#5f8fa8"), place);
    }
  }
  const top = createBlock(width + 0.2, 0.14, 0.18);
  addPart(frame, top, wood, [0, height + 0.06, 0.06]);
  const board = createBox(width + 0.45, 0.13, 0.5, 0.03);
  addPart(frame, board, cel("#c9bfc4"), [0, -0.06, 0.2]);
  const curtain = cel(["#c9402a", "#2f7f92", "#8a5aa8"][index % 3] ?? "");
  for (const side of [-1, 1]) {
    const cloth = createBox(0.2, height * 0.94, 0.07, 0.03);
    addPart(frame, cloth, curtain, [side * 0.52, height * 0.52, 0.03]);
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

/** Whoever throws has had it with whatever they throw. */
export function buildNeighbor(piece: Thing, index: number): void {
  const skin = [
    "#e0a04a",
    "#cfdc8c",
    "#e5806a",
    "#b98ad6",
    "#f0d8a0",
    "#8fc4a0",
  ];
  const shirt = [
    "#efe4c8",
    "#2f7f92",
    "#f4d01c",
    "#efe4c8",
    "#c9402a",
    "#27506a",
  ];
  const face = cel(skin[index % skin.length] ?? "");
  const cloth = cel(shirt[index % shirt.length] ?? "");
  addPart(piece, createCapsule(0.3, 0.3, 16), cloth, [0, 0.2, 0]);
  addPart(piece, createBall(0.27, 18, 12), face, [0, 0.74, 0.03]).scale.y =
    1.12;
  addPart(piece, createBall(0.09, 10, 8), face, [0, 0.71, 0.32]);
  for (const side of [-1, 1]) {
    const eye = createDisc(0.055, 12);
    addDecal(piece, eye, flat("#fff6dc"), [side * 0.1, 0.83, 0.3]);
    const pupil = createDisc(0.026, 10);
    addDecal(piece, pupil, flat(palette.ink), [side * 0.09, 0.82, 0.31]);
    // Nobody up there is in a good mood.
    const brow = createBlock(0.16, 0.05, 0.05);
    addPart(piece, brow, cel(palette.ink), [
      side * 0.11,
      0.92,
      0.28,
    ]).rotation.z = side * 0.42;
    const arm = createCapsule(0.08, 0.46, 10);
    const part = addPart(piece, arm, face, [side * 0.36, 0.42, 0.24]);
    part.rotation.set(-1.1, 0, side * 0.35);
    addPart(piece, createBall(0.11, 10, 8), face, [side * 0.42, 0.55, 0.5]);
  }
  const mouth = createPanel(0.17, 0.09);
  addDecal(piece, mouth, flat(palette.ink), [0, 0.58, 0.29]);
  if (index % 2 === 0) {
    // In curlers, because tomorrow is Tuesday.
    for (const x of [-0.18, 0, 0.18]) {
      const curler = createCylinder(0.08, 0.08, 0.17, 10);
      const place: Position = [x, 1.02 - Math.abs(x) * 0.4, 0.02];
      addPart(piece, curler, cel("#f0a0b8"), place).rotation.z = Math.PI / 2;
    }
  } else {
    const cap = createCylinder(0.05, 0.28, 0.34, 14);
    addPart(piece, cap, cel("#7fb0d0"), [0.05, 1.1, 0]).rotation.z = -0.25;
    addPart(piece, createBall(0.08, 10, 8), cel(palette.bone), [0.13, 1.28, 0]);
  }
}
