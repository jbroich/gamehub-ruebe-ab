import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, Part } from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
} from "../shapes/geometries.ts";

/**
 * The neighbors, whom the gang lives off. About half as tall as the six who
 * play, in dull colors and of few triangles, because there are dozens of them.
 * Nobody here is a leek, a pepper or an onion: those are on the pads.
 */
export type Kind =
  | "POTATO"
  | "CARROT"
  | "RADISH"
  | "PEA_POD"
  | "MUSHROOM"
  | "PUMPKIN"
  | "BEET"
  | "GARLIC";

export type Wear =
  | "APRON"
  | "CAP"
  | "HELMET"
  | "COOK"
  | "STRAW_HAT"
  | "BEANIE"
  | "MASK"
  | "HEADSCARF";

export type Tool =
  | "HAMMER"
  | "TORCH"
  | "RAKE"
  | "CARDS"
  | "MUG"
  | "SPOON"
  | "CLEAVER"
  | "HOOK"
  | "CLIPBOARD"
  | "BAG"
  | "ROD";

export type Load = "CRATE" | "SACK" | "ICE" | "FISH";

interface Shape {
  readonly color: string;
  /** Where the arms begin, to both sides */
  readonly shoulder: readonly [x: number, y: number];
  readonly face: readonly [y: number, z: number, size: number];
  /** Where a hat sits, and how wide the head is there */
  readonly crown: readonly [y: number, radius: number];
  readonly build: (body: Object3D, color: string) => void;
}

/** How far an angler lifts the arm */
export const anglingArm = -0.5;

/** Feet that anybody can see below the belly */
const footHeight = 0.14;

function addSkin(
  body: Object3D,
  radius: number,
  color: string,
  y: number,
  [x, up, z]: readonly [number, number, number],
): Part {
  const ball = createBall(radius, 11, 7);
  const part = addPart(body, ball, cel(color), [0, y + footHeight, 0]);
  part.scale.set(x, up, z);
  return part;
}

function addLeaves(
  body: Object3D,
  y: number,
  color: string,
  length = 0.34,
): void {
  for (const angle of [-0.65, 0.05, 0.7]) {
    const leaf = createCone(0.07, length, 5);
    const part = addPart(body, leaf, cel(color), [
      Math.sin(angle) * length * 0.4,
      y + footHeight + Math.cos(angle) * length * 0.4,
      0,
    ]);
    part.rotation.z = -angle;
  }
}

const shapes: Record<Kind, Shape> = {
  POTATO: {
    color: "#94714a",
    shoulder: [0.3, 0.62],
    face: [0.66, 0.29, 1],
    crown: [0.94, 0.24],
    build(body, color) {
      addSkin(body, 0.34, color, 0.4, [1, 1.24, 0.9]);
      for (const [x, y] of [
        [-0.17, 0.34],
        [0.2, 0.86],
      ] as const) {
        addDecal(body, createDisc(0.03, 6), flat("#574027"), [x, y, 0.285]);
      }
    },
  },
  CARROT: {
    color: "#b9642f",
    shoulder: [0.24, 0.74],
    face: [0.86, 0.23, 0.85],
    crown: [1.1, 0.22],
    build(body, color) {
      const cone = createCylinder(0.27, 0.1, 0.86, 12);
      addPart(body, cone, cel(color), [0, 0.43 + footHeight, 0]);
      addSkin(body, 0.27, color, 0.86, [1, 0.5, 1]);
      addLeaves(body, 0.96, "#3f6229");
    },
  },
  RADISH: {
    color: "#a03c5c",
    shoulder: [0.32, 0.55],
    face: [0.58, 0.32, 1],
    crown: [0.82, 0.22],
    build(body, color) {
      addSkin(body, 0.35, color, 0.42, [1, 0.96, 0.95]);
      addSkin(body, 0.31, "#a59a8c", 0.29, [0.98, 0.85, 0.94]);
      addLeaves(body, 0.74, "#46692c", 0.42);
    },
  },
  PEA_POD: {
    color: "#678a3d",
    shoulder: [0.2, 0.72],
    face: [0.9, 0.2, 0.8],
    crown: [1.2, 0.14],
    build(body, color) {
      addSkin(body, 0.23, color, 0.56, [0.95, 2.4, 0.9]);
      for (const y of [0.36, 0.56]) {
        const pea = createBall(0.1, 8, 6);
        addPart(body, pea, cel("#7d9a48"), [0, y, 0.14]);
      }
      const tip = createCone(0.06, 0.2, 5);
      addPart(body, tip, cel("#3f6229"), [0.03, 1.26, 0]).rotation.z = -0.4;
    },
  },
  MUSHROOM: {
    color: "#b5a289",
    shoulder: [0.2, 0.5],
    face: [0.52, 0.2, 0.85],
    crown: [0.98, 0.2],
    build(body, color) {
      const stem = createCylinder(0.19, 0.23, 0.58, 12);
      addPart(body, stem, cel(color), [0, 0.29 + footHeight, 0]);
      const cap = createCylinder(0.16, 0.45, 0.3, 14);
      addPart(body, cap, cel("#7d5040"), [0, 0.84, 0]);
      for (const [x, y] of [
        [-0.17, 0.82],
        [0.13, 0.88],
        [0.2, 0.76],
      ] as const) {
        const dot = createDisc(0.04, 6);
        const z = 0.44 - (y - 0.69) * 0.96 - Math.abs(x) * 0.22;
        addDecal(body, dot, flat("#b9a88c"), [x, y, z]).rotation.x = -0.7;
      }
    },
  },
  PUMPKIN: {
    color: "#b56826",
    shoulder: [0.42, 0.52],
    face: [0.56, 0.4, 1.15],
    crown: [0.78, 0.26],
    build(body, color) {
      for (const [x, tone] of [
        [-0.22, color],
        [0.22, color],
        [0, "#9c561f"],
      ] as const) {
        const wedge = addSkin(body, 0.35, tone, 0.36, [0.72, 0.95, 1.12]);
        wedge.position.x = x;
      }
      const stalk = createCylinder(0.04, 0.07, 0.18, 6);
      addPart(body, stalk, cel("#3f5a26"), [0, 0.88, 0]).rotation.z = 0.25;
    },
  },
  BEET: {
    color: "#783656",
    shoulder: [0.3, 0.56],
    face: [0.6, 0.31, 1],
    crown: [0.86, 0.22],
    build(body, color) {
      addSkin(body, 0.34, color, 0.44, [1, 1, 0.95]);
      const root = createCone(0.12, 0.26, 8);
      addPart(body, root, cel(color), [0, 0.18, 0]).rotation.x = Math.PI;
      addLeaves(body, 0.74, "#5a3a4a", 0.4);
    },
  },
  GARLIC: {
    color: "#b2a991",
    shoulder: [0.3, 0.5],
    face: [0.54, 0.31, 0.95],
    crown: [0.86, 0.15],
    build(body, color) {
      addSkin(body, 0.33, color, 0.36, [1, 0.95, 0.95]);
      const neck = createCylinder(0.05, 0.16, 0.3, 8);
      addPart(body, neck, cel("#8d866f"), [0, 0.92, 0]);
    },
  },
};

export function shoulderOf(kind: Kind): readonly [x: number, y: number] {
  return shapes[kind].shoulder;
}

/**
 * Whoever stands below an awning would drown in its shadow. The lamps in the
 * stall shine from below, so nothing of them is dark.
 */
export function lightUp(part: Object3D): void {
  part.traverse((piece) => {
    if (!(piece instanceof Part) || piece.isDecal) return;
    Object.assign(piece, { paint: { ...piece.paint, finish: "FLAT" } });
  });
}

/** The body with its feet at the origin. The arms follow joints of their own. */
export function buildBody(
  body: Object3D,
  kind: Kind,
  wears: readonly Wear[],
  load?: Load,
): void {
  const shape = shapes[kind];
  shape.build(body, shape.color);
  for (const side of [-1, 1]) {
    const shoe = createBlock(0.16, 0.13, 0.26);
    addPart(body, shoe, cel(palette.rubber), [side * 0.13, 0.065, 0.05]);
  }
  const [faceY, faceZ, size] = shape.face;
  if (!wears.includes("MASK")) addFace(body, faceY, faceZ, size);
  for (const wear of wears) addWear[wear](body, shape);
  if (load) addLoad[load](body, shape.shoulder[1]);
}

/** An arm that hangs down from its shoulder, with whatever the hand holds. */
export function buildArm(arm: Object3D, kind: Kind, tool?: Tool): void {
  const { color } = shapes[kind];
  const limb = createCylinder(0.05, 0.045, 0.34, 6);
  addPart(arm, limb, cel(color), [0, -0.16, 0]);
  addPart(arm, createBall(0.08, 6, 5), cel(color), [0, -0.35, 0]);
  if (tool) addTool[tool](arm);
}

/** Small eyes under heavy brows, like everybody around here. */
function addFace(body: Object3D, y: number, z: number, size: number): void {
  const white = flat("#cfc4a4");
  const ink = flat(palette.ink);
  for (const side of [-1, 1]) {
    const eye = createDisc(0.066 * size, 8);
    addDecal(body, eye, white, [side * 0.1 * size, y, z + 0.02]);
    const pupil = createDisc(0.028 * size, 6);
    addDecal(body, pupil, ink, [side * 0.085 * size, y - 0.008, z + 0.03]);
    const brow = createBlock(0.18 * size, 0.05 * size, 0.012);
    addDecal(body, brow, ink, [
      side * 0.1 * size,
      y + 0.066 * size,
      z + 0.034,
    ]).rotation.z = side * 0.34;
  }
  const mouth = createCutout([
    [-0.12 * size, 0.02 * size],
    [0.12 * size, 0.03 * size],
    [0.05 * size, -0.07 * size],
    [-0.07 * size, -0.05 * size],
  ]);
  addDecal(body, mouth, ink, [0, y - 0.15 * size, z + 0.02]);
}

const addWear: Record<Wear, (body: Object3D, shape: Shape) => void> = {
  APRON(body, { face: [y, z] }) {
    const bib = createCylinder(z + 0.045, z + 0.06, 0.3, 10);
    const part = addPart(body, bib, cel("#a89f86"), [0, y - 0.32, 0]);
    // Only around the front half would be right, but the back is in the dark.
    part.scale.z = 1.02;
  },
  CAP(body, { crown: [y, radius] }) {
    const cloth = cel("#3a4a52");
    const cap = createCylinder(radius * 0.92, radius * 1.05, 0.13, 10);
    addPart(body, cap, cloth, [0, y, 0]);
    const visor = createBlock(radius * 1.7, 0.03, 0.2);
    addPart(body, visor, cloth, [0, y - 0.04, radius + 0.06]);
  },
  HELMET(body, { crown: [y, radius] }) {
    const dome = createBall(radius * 1.2, 10, 6);
    const shell = cel("#b08a1e");
    addPart(body, dome, shell, [0, y - 0.03, 0]).scale.y = 0.75;
    const brim = createCylinder(radius * 1.45, radius * 1.45, 0.035, 12);
    addPart(body, brim, shell, [0, y - 0.04, 0.03]);
  },
  COOK(body, { crown: [y, radius] }) {
    const cloth = cel("#b5ac96");
    const band = createCylinder(radius, radius, 0.16, 10);
    addPart(body, band, cloth, [0, y + 0.04, 0]);
    const top = createBall(radius * 1.35, 10, 6);
    addPart(body, top, cloth, [0.02, y + 0.2, 0]).scale.y = 0.6;
  },
  STRAW_HAT(body, { crown: [y, radius] }) {
    const straw = cel("#a98d48");
    const brim = createCylinder(radius * 1.9, radius * 2.05, 0.04, 12);
    addPart(body, brim, straw, [0, y - 0.02, 0]).rotation.z = 0.08;
    const top = createCylinder(radius * 0.8, radius, 0.18, 10);
    addPart(body, top, straw, [0, y + 0.08, 0]).rotation.z = 0.08;
  },
  BEANIE(body, { crown: [y, radius] }) {
    const wool = cel("#6b3a44");
    const cap = createBall(radius * 1.12, 10, 6);
    addPart(body, cap, wool, [0, y - 0.03, 0]).scale.y = 0.85;
    const roll = createCylinder(radius * 1.16, radius * 1.16, 0.08, 10);
    addPart(body, roll, cel("#8a5058"), [0, y - 0.05, 0]);
  },
  MASK(body, { face: [y, z, size] }) {
    const iron = createBlock(0.44 * size, 0.42 * size, 0.16);
    addPart(body, iron, cel(palette.iron), [0, y, z]);
    const slit = createBlock(0.28 * size, 0.09 * size, 0.02);
    addDecal(body, slit, flat(palette.neonBlue), [0, y + 0.05, z + 0.085]);
  },
  HEADSCARF(body, { crown: [y, radius] }) {
    const cloth = cel("#7a4a62");
    const scarf = createBall(radius * 1.25, 10, 6);
    addPart(body, scarf, cloth, [0, y - 0.06, -0.04]).scale.y = 0.8;
    const knot = createCone(0.08, 0.2, 5);
    addPart(body, knot, cloth, [0.05, y - 0.14, -radius * 1.2]).rotation.x =
      -2.2;
  },
};

const steel = cel(palette.steel);
const wood = cel(palette.darkPlank);

function addHandle(arm: Object3D, length: number, back = 0.1): void {
  const handle = createBlock(0.05, 0.05, length);
  addPart(arm, handle, wood, [0, -0.36, length / 2 - back]);
}

/** Along the hand: with the arm stretched out, a tool points up. */
const addTool: Record<Tool, (arm: Object3D) => void> = {
  HAMMER(arm) {
    addHandle(arm, 0.42);
    addPart(arm, createBlock(0.12, 0.28, 0.14), steel, [0, -0.36, 0.34]);
  },
  TORCH(arm) {
    addHandle(arm, 0.2);
    const tube = createCylinder(0.03, 0.04, 0.24, 6);
    addPart(arm, tube, steel, [0, -0.5, 0.06]).rotation.x = 0.3;
  },
  RAKE(arm) {
    addPart(arm, createBlock(0.05, 0.05, 1.3), wood, [0, -0.36, -0.2]);
    addPart(arm, createBlock(0.4, 0.12, 0.05), steel, [0, -0.4, -0.86]);
  },
  CARDS(arm) {
    for (const lean of [-0.35, 0, 0.35]) {
      const card = createBlock(0.13, 0.02, 0.2);
      addPart(arm, card, cel("#c9c0a6"), [
        lean * 0.25,
        -0.4 - lean * 0.02,
        0.12,
      ]).rotation.y = lean;
    }
  },
  MUG(arm) {
    const mug = createCylinder(0.09, 0.08, 0.2, 8);
    addPart(arm, mug, cel("#a89f86"), [0, -0.4, 0.1]).rotation.x = Math.PI / 2;
  },
  SPOON(arm) {
    addPart(arm, createBlock(0.045, 0.045, 0.7), wood, [0, -0.36, -0.2]);
  },
  CLEAVER(arm) {
    addHandle(arm, 0.24);
    addPart(arm, createBlock(0.03, 0.2, 0.3), steel, [0, -0.4, 0.28]);
  },
  HOOK(arm) {
    addHandle(arm, 0.6);
    addPart(arm, createBlock(0.05, 0.22, 0.05), steel, [0, -0.44, 0.5]);
  },
  CLIPBOARD(arm) {
    addPart(arm, createBlock(0.28, 0.03, 0.36), wood, [0, -0.42, 0.12]);
    addPart(
      arm,
      createBlock(0.22, 0.02, 0.28),
      cel("#c9c0a6"),
      [0, -0.4, 0.13],
    );
  },
  ROD(arm) {
    const rod = createCylinder(0.012, 0.03, 1.9, 5);
    addPart(arm, rod, wood, [0, -0.36, 0.8]).rotation.x = Math.PI / 2;
    // With the arm stretched out as the anglers do, it hangs straight down.
    const line = createBlock(0.014, 2, 0.014);
    const part = addDecal(arm, line, cel("#a0957c"), [0, -1.24, 1.27]);
    part.rotation.x = -anglingArm;
  },
  BAG(arm) {
    const bag = createBlock(0.3, 0.32, 0.18);
    addPart(arm, bag, cel("#7d5226"), [0, -0.58, 0]);
    addPart(arm, createCone(0.08, 0.26, 5), cel("#46692c"), [0.05, -0.36, 0]);
  },
};

/** In front of the belly, and both arms hold it. */
const addLoad: Record<Load, (body: Object3D, shoulder: number) => void> = {
  CRATE(body, shoulder) {
    const y = shoulder - 0.02;
    addPart(body, createBlock(0.62, 0.36, 0.4), wood, [0, y, 0.52]);
    for (const side of [-0.1, 0.1]) {
      const board = createBlock(0.66, 0.12, 0.44);
      addPart(body, board, cel("#96683a"), [0, y + side, 0.52]);
    }
    for (const x of [-0.18, 0.02, 0.2]) {
      const fruit = createBall(0.12, 8, 5);
      addPart(body, fruit, cel("#8f3a2c"), [x, y + 0.22, 0.52]);
    }
  },
  SACK(body, shoulder) {
    const sack = createBall(0.34, 10, 7);
    const part = addPart(body, sack, cel("#94794a"), [0, shoulder, 0.52]);
    part.scale.set(1.25, 0.72, 0.75);
  },
  ICE(body, shoulder) {
    const ice = createBlock(0.6, 0.38, 0.4);
    addPart(body, ice, cel("#9fd0da"), [0, shoulder, 0.52]);
  },
  FISH(body, shoulder) {
    const fish = createBall(0.2, 10, 6);
    const part = addPart(body, fish, cel("#7d9fa8"), [0, shoulder, 0.48]);
    part.scale.set(2.3, 0.75, 0.7);
    const tail = createCone(0.2, 0.26, 4);
    addPart(body, tail, cel("#5f8089"), [0.52, shoulder, 0.48]).rotation.z =
      Math.PI / 2;
  },
};
