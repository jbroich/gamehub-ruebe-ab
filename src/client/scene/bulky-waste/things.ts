import { Vector3 } from "three";
import type { DropKind } from "../../../shared/minigames/bulky-waste.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  type Part,
  type Thing,
  toVector,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCapsule,
  createCone,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";

/**
 * Everything that flies out of a window. It stands on its lower side, and nobody
 * has to compare colors to find out what it is.
 */

function turnToFront(part: Part): void {
  part.rotation.x = Math.PI / 2;
}

/** From the seventies, and it still only gets one station. */
function buildRadio(piece: Thing): void {
  addPart(
    piece,
    createBox(0.96, 0.58, 0.34, 0.07),
    cel("#d9641a"),
    [0, 0.32, 0],
  );
  const front = createBox(0.84, 0.44, 0.05, 0.03);
  addPart(piece, front, cel("#efe4c8"), [0, 0.32, 0.17]);
  const speaker = createCylinder(0.17, 0.17, 0.06, 20);
  turnToFront(addPart(piece, speaker, cel(palette.iron), [-0.2, 0.32, 0.2]));
  addDecal(
    piece,
    createDisc(0.08, 14),
    flat(palette.acid),
    [-0.2, 0.32, 0.235],
  );
  addDecal(piece, createPanel(0.32, 0.1), flat(palette.ink), [0.2, 0.43, 0.2]);
  for (const x of [0.1, 0.3]) {
    const knob = createCylinder(0.055, 0.055, 0.07, 12);
    turnToFront(addPart(piece, knob, cel(palette.red), [x, 0.24, 0.21]));
  }
  const rod = cel(palette.steel);
  addRod(
    piece,
    toVector([0.36, 0.6, 0]),
    toVector([0.62, 1.12, 0]),
    0.022,
    rod,
  );
  addPart(piece, createBall(0.045, 10, 8), rod, [0.62, 1.12, 0]);
}

/** Fell out of favor when he started to look back. */
function buildGnome(piece: Thing): void {
  const coat = cel("#2f7f92");
  addPart(piece, createCylinder(0.2, 0.3, 0.46, 18), coat, [0, 0.27, 0]);
  const belt = createCylinder(0.27, 0.28, 0.08, 18);
  addPart(piece, belt, cel(palette.ink), [0, 0.24, 0]);
  addPart(
    piece,
    createBox(0.12, 0.1, 0.04, 0.01),
    cel(palette.acid),
    [0, 0.24, 0.28],
  );
  for (const side of [-1, 1]) {
    const boot = createBall(0.13, 12, 8);
    addPart(piece, boot, cel("#5e3a1c"), [side * 0.14, 0.09, 0.12]);
    const arm = addPart(piece, createCapsule(0.07, 0.2, 10), coat, [
      side * 0.27,
      0.42,
      0.06,
    ]);
    arm.rotation.z = side * 0.75;
  }
  const beard = createCone(0.23, 0.42, 14);
  addPart(piece, beard, cel(palette.bone), [0, 0.5, 0.1]).rotation.x = Math.PI;
  addPart(piece, createBall(0.19, 16, 12), cel("#f0b48a"), [0, 0.68, 0.02]);
  addPart(piece, createBall(0.07, 10, 8), cel("#e5806a"), [0, 0.66, 0.21]);
  for (const side of [-1, 1]) {
    addDecal(piece, createDisc(0.026, 10), flat(palette.ink), [
      side * 0.08,
      0.735,
      0.215,
    ]);
  }
  addPart(
    piece,
    createCone(0.24, 0.56, 16),
    cel(palette.red),
    [0, 1.03, -0.02],
  ).rotation.x = -0.08;
}

/** With a shade that already looked old when it was new. */
function buildLamp(piece: Thing): void {
  const brass = cel("#c48a4a");
  addPart(piece, createCylinder(0.13, 0.24, 0.09, 18), brass, [0, 0.05, 0]);
  addPart(piece, createBall(0.13, 14, 10), cel(palette.teal), [0, 0.22, 0]);
  addPart(piece, createCylinder(0.035, 0.035, 0.42, 10), brass, [0, 0.46, 0]);
  const shade = createCylinder(0.2, 0.42, 0.44, 20);
  addPart(piece, shade, flat(palette.lampLight), [0, 0.82, 0]);
  for (const [y, radius] of [
    [0.61, 0.425],
    [1.03, 0.205],
  ] as const) {
    const trim = createCylinder(radius, radius, 0.05, 20);
    addPart(piece, trim, cel(palette.red), [0, y, 0]);
  }
  for (let tassel = 0; tassel < 8; tassel++) {
    const angle = (tassel / 8) * 2 * Math.PI;
    addPart(piece, createCapsule(0.028, 0.07, 6), cel(palette.red), [
      Math.sin(angle) * 0.4,
      0.53,
      Math.cos(angle) * 0.4,
    ]);
  }
}

const crown: readonly FlatPoint[] = [
  [-0.17, 0.2],
  [-0.1, 0.24],
  [0, 0.19],
  [0.1, 0.24],
  [0.17, 0.2],
  [0.18, 0.02],
  [0.12, -0.24],
  [0.05, -0.23],
  [0, -0.06],
  [-0.05, -0.23],
  [-0.12, -0.24],
  [-0.18, 0.02],
];

/** Grandpa is going to look for it tomorrow morning. */
function buildTooth(piece: Thing): void {
  const water = cel("#7fc4d6");
  addPart(piece, createCylinder(0.29, 0.24, 0.42, 20), water, [0, 0.25, 0]);
  const rim = createCylinder(0.31, 0.29, 0.12, 20);
  addPart(piece, rim, cel("#d6f0f4"), [0, 0.52, 0]);
  addPart(
    piece,
    createCylinder(0.25, 0.25, 0.06, 20),
    cel("#d6f0f4"),
    [0, 0.03, 0],
  );
  const tooth = createSlab(crown, 0.2);
  const gold = addPart(piece, tooth, cel("#ffcb1f"), [0, 0.86, -0.1]);
  gold.scale.set(1.55, 1.55, 1);
  const shine = createDisc(0.05, 8);
  addDecal(piece, shine, flat("#fff6cf"), [-0.13, 1, 0.105]);
}

/** Has not been opened for three summers, and for good reason. */
function buildFridge(piece: Thing): void {
  const body = createBox(1.15, 1.75, 0.95, 0.1);
  addPart(piece, body, cel("#c9d8d4"), [0, 0.89, 0]);
  const door = createBox(1.05, 1.06, 0.09, 0.06);
  addPart(piece, door, cel("#dfe9e4"), [0, 0.62, 0.5]);
  const small = createBox(1.05, 0.5, 0.09, 0.06);
  addPart(piece, small, cel("#dfe9e4"), [0, 1.44, 0.5]);
  for (const [y, high] of [
    [0.9, 0.36],
    [1.38, 0.2],
  ] as const) {
    const handle = createBox(0.07, high, 0.1, 0.02);
    addPart(piece, handle, cel(palette.iron), [0.38, y, 0.58]);
  }
  // What tries to get out.
  for (const [x, y, size] of [
    [-0.42, 0.12, 0.13],
    [-0.25, 0.08, 0.1],
    [-0.5, 0.3, 0.08],
  ] as const) {
    const mold = createBall(size, 10, 8);
    addPart(piece, mold, cel(palette.leaf), [x, y, 0.53]);
  }
}

const lid: readonly FlatPoint[] = [
  [-1.15, -0.72],
  [1.15, -0.72],
  [1.15, 0.1],
  [0.55, 0.28],
  [0.1, 0.74],
  [-0.55, 0.86],
  [-1.15, 0.8],
];

/** Nobody in this house was ever able to play it. That did not stop them. */
function buildPiano(piece: Thing): void {
  const black = cel("#2f2536");
  const body = addPart(piece, createSlab(lid, 0.42), black, [0, 0.72, -0.05]);
  body.rotation.x = Math.PI / 2;
  const top = addPart(
    piece,
    createSlab(lid, 0.07),
    cel("#43364e"),
    [0, 1.35, -0.38],
  );
  top.rotation.x = Math.PI / 2 - 0.55;
  const board = createBox(2.3, 0.12, 0.5, 0.03);
  addPart(piece, board, black, [0, 0.4, 0.86]);
  addPart(
    piece,
    createBox(1.98, 0.07, 0.36, 0.02),
    cel(palette.bone),
    [0, 0.49, 0.89],
  );
  for (let key = 0; key < 14; key++) {
    if (key % 7 === 2 || key % 7 === 6) continue;
    const dark = createBlock(0.07, 0.06, 0.2);
    addPart(piece, dark, cel(palette.ink), [key * 0.14 - 0.9, 0.54, 0.82]);
  }
  for (const [x, z] of [
    [-0.95, 0.55],
    [0.95, 0.55],
    [-0.5, -0.6],
  ] as const) {
    addPart(piece, createCylinder(0.09, 0.06, 0.36, 10), black, [x, 0.18, z]);
  }
}

/** With feet like a lion, and a duck that did not jump in time. */
function buildTub(piece: Thing): void {
  const enamel = cel("#e8eef0");
  const body = addPart(
    piece,
    createCylinder(0.62, 0.42, 0.62, 28),
    enamel,
    [0, 0.5, 0],
  );
  body.scale.set(1.9, 1, 1);
  const rim = addPart(
    piece,
    createRing(0.62, 0.07, 8, 36),
    enamel,
    [0, 0.82, 0],
  );
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(1.9, 1, 1);
  const water = addPart(
    piece,
    createCylinder(0.56, 0.56, 0.02, 28),
    cel("#5fb0c8"),
    [0, 0.76, 0],
  );
  water.scale.set(1.9, 1, 1);
  for (const x of [-0.7, 0.7]) {
    for (const z of [-0.28, 0.28]) {
      addPart(piece, createBall(0.13, 10, 8), cel("#c48a4a"), [x, 0.13, z]);
    }
  }
  const tap = [
    new Vector3(-1.12, 0.8, 0),
    new Vector3(-1.14, 1.16, 0),
    new Vector3(-0.92, 1.22, 0),
    new Vector3(-0.84, 1.04, 0),
  ];
  const pipe = createTube(tap, { radius: 0.055, segments: 16, sides: 8 });
  addPart(piece, pipe, cel(palette.steel));
  const duck = cel(palette.acid);
  addPart(piece, createBall(0.17, 14, 10), duck, [0.42, 0.88, 0.05]).scale.x =
    1.3;
  addPart(piece, createBall(0.11, 12, 8), duck, [0.56, 1.06, 0.05]);
  addPart(
    piece,
    createCone(0.05, 0.12, 8),
    cel(palette.orange),
    [0.69, 1.05, 0.05],
  ).rotation.z = -Math.PI / 2;
}

/** The lid has not closed since Tuesday. */
function buildDiapers(piece: Thing): void {
  addPart(
    piece,
    createCylinder(0.47, 0.36, 0.86, 20),
    cel("#5f8f4a"),
    [0, 0.44, 0],
  );
  for (const y of [0.24, 0.6]) {
    const hoop = createCylinder(0.38 + y * 0.12, 0.37 + y * 0.12, 0.06, 20);
    addPart(piece, hoop, cel("#3f6a34"), [0, y, 0]);
  }
  for (const [x, y, z, size] of [
    [-0.2, 0.95, 0.12, 0.23],
    [0.2, 0.98, 0.08, 0.25],
    [0, 1.18, 0, 0.22],
    [0.05, 0.92, -0.22, 0.22],
    [0.46, 0.34, 0.34, 0.16],
  ] as const) {
    const bundle = addPart(piece, createBall(size, 12, 8), cel("#f2ead6"), [
      x,
      y,
      z,
    ]);
    bundle.scale.y = 0.74;
    const tape = createBlock(size * 0.8, 0.05, 0.03);
    addPart(piece, tape, cel("#7fb0d0"), [x, y + 0.02, z + size * 0.94]);
  }
  for (const [x, y] of [
    [-0.16, 1.06],
    [0.2, 1.22],
    [0.12, 0.9],
  ] as const) {
    addDecal(piece, createDisc(0.07, 9), flat("#8a6a1f"), [x, y, 0.35]);
  }
  const cover = createCylinder(0.5, 0.5, 0.09, 20);
  addPart(piece, cover, cel("#3f6a34"), [-0.52, 1.02, -0.12]).rotation.z = 1.05;
}

/** Oak. It took six people to get it up there, and only one to get it down. */
function buildWardrobe(piece: Thing): void {
  const oak = cel("#8a5a2a");
  const dark = cel("#5e3a1c");
  addPart(piece, createBox(3.5, 2.9, 1.25, 0.06), oak, [0, 1.65, 0]);
  addPart(piece, createBox(3.8, 0.24, 1.5, 0.05), dark, [0, 3.18, 0]);
  addPart(piece, createBox(3.8, 0.26, 1.5, 0.05), dark, [0, 0.24, 0]);
  const top = createCylinder(0.95, 0.95, 0.2, 26);
  const gable = addPart(piece, top, dark, [0, 3.2, 0.6]);
  turnToFront(gable);
  addPart(piece, createBall(0.2, 14, 10), cel(palette.acid), [0, 3.72, 0.66]);
  for (const side of [-1, 1]) {
    const door = createBox(1.6, 2.5, 0.1, 0.03);
    addPart(piece, door, cel("#a86f36"), [side * 0.84, 1.66, 0.64]);
    for (const y of [1.02, 2.28]) {
      const panel = createBox(1.16, 1, 0.08, 0.04);
      addPart(piece, panel, cel("#c48a4a"), [side * 0.84, y, 0.7]);
    }
    const knob = createBall(0.08, 10, 8);
    addPart(piece, knob, cel(palette.acid), [side * 0.14, 1.66, 0.76]);
    for (const z of [-0.45, 0.45]) {
      const foot = createBall(0.2, 12, 8);
      addPart(piece, foot, dark, [side * 1.55, 0.14, z]);
    }
  }
  // Something does not want to stay inside.
  const sleeve = createCapsule(0.13, 0.62, 12);
  const arm = addPart(piece, sleeve, cel(palette.red), [0.05, 0.62, 0.78]);
  arm.rotation.z = 0.2;
}

export const builders: Readonly<Record<DropKind, (piece: Thing) => void>> = {
  RADIO: buildRadio,
  GNOME: buildGnome,
  LAMP: buildLamp,
  TOOTH: buildTooth,
  FRIDGE: buildFridge,
  PIANO: buildPiano,
  TUB: buildTub,
  DIAPERS: buildDiapers,
  WARDROBE: buildWardrobe,
};
