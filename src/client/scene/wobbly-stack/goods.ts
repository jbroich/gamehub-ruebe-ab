import { stackSizes } from "../../../shared/minigames/barrel-stack.ts";
import { arrow, signs, type Sign } from "../../minigames/wobbly-stack/signs.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createCutout,
  createCylinder,
  createDisc,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { boardDepth } from "./measures.ts";

const { barrel, board, tray } = stackSizes;

/** The origin is in the middle of the bottom, as in the rules. */
export function buildBarrel(piece: Thing): void {
  const { radius, height } = barrel;
  const body = createCylinder(radius - 0.02, radius - 0.02, height, 26);
  addPart(piece, body, cel(palette.blue), [0, height / 2, 0]);
  const hoop = createCylinder(radius, radius, 0.07, 26);
  for (const share of [0.045, 0.35, 0.66, 0.955]) {
    addPart(piece, hoop, cel("#1f5a6c"), [0, share * height, 0]);
  }
  const lid = createCylinder(radius - 0.06, radius - 0.06, 0.02, 26);
  addPart(piece, lid, cel("#2a83a3"), [0, height - 0.002, 0]);
  const label = createCylinder(radius - 0.012, radius - 0.012, 0.2, 26);
  // A band around the barrel, so that everybody sees it rolling.
  addPart(piece, label, cel(palette.bone), [0, 0.505 * height, 0]);
}

/** A cardboard tray that is slightly too full. The eggs are on their own. */
export function buildTray(piece: Thing): void {
  const { halfWidth } = tray;
  const base = createBlock(2 * halfWidth, 0.09, 0.62);
  addPart(piece, base, cel("#8d8794"), [0, 0.045, 0]);
  const rim = createBlock(2 * halfWidth + 0.06, 0.035, 0.68);
  addPart(piece, rim, cel("#a7a0ad"), [0, 0.095, 0]);
}

export const eggCount = 12;

/** Where an egg sits in the tray. */
export function findNest(egg: number): readonly [x: number, z: number] {
  const [column, row] = [egg % 6, Math.floor(egg / 6)];
  return [(column - 2.5) * 0.195, (row - 0.5) * 0.28];
}

export function buildEgg(piece: Thing): void {
  const color = cel("#f3e6cf");
  addPart(piece, createBall(0.085, 12, 9), color).scale.y = 1.32;
}

const splash: readonly FlatPoint[] = [
  [0.3, 0.02],
  [0.2, 0.13],
  [0.24, 0.26],
  [0.08, 0.2],
  [-0.05, 0.31],
  [-0.12, 0.17],
  [-0.31, 0.15],
  [-0.21, 0],
  [-0.27, -0.17],
  [-0.09, -0.16],
  [0.03, -0.29],
  [0.11, -0.15],
  [0.27, -0.14],
];

/** What an egg looks like afterwards. */
export function buildSplash(piece: Thing): void {
  const white = createCutout(splash);
  const yolk = createDisc(0.105, 18);
  for (const [shape, paint, height] of [
    [white, flat(palette.bone), 0.012],
    [yolk, flat("#f2a81d"), 0.024],
  ] as const) {
    const part = addDecal(piece, shape, paint, [0, height, 0]);
    part.rotation.x = -Math.PI / 2;
  }
}

/** A whole board, for when it falls without breaking. */
export function buildBoard(piece: Thing): void {
  const { halfWidth, height } = board;
  for (let slat = 0; slat < 3; slat++) {
    const width = boardDepth / 3;
    const plank = createBlock(2 * halfWidth, height, width * 0.94);
    const color = slat % 2 ? palette.palePlank : palette.plank;
    const place = [0, height / 2, (slat - 1) * width] as const;
    addPart(piece, plank, cel(color), place);
  }
}

/** Around the barrel somebody points at. */
export function buildCollar(piece: Thing): void {
  const radius = barrel.radius + 0.05;
  const ring = createCylinder(radius, radius, 0.12, 26);
  for (const share of [0.08, 0.92]) {
    const place = [0, share * barrel.height, 0] as const;
    addPart(piece, ring, flat(palette.bone), place);
  }
}

/** What a barrel says about itself: a band all around, and a plate in front. */
export function buildSign(piece: Thing, { color, plate, marks }: Sign): void {
  const radius = barrel.radius + 0.004;
  const band = createCylinder(radius, radius, 0.26, 26);
  addPart(piece, band, flat(color));
  const [size, depth] = [0.25, 0.03];
  const scale = (outline: Sign["plate"]) =>
    outline.map(([x, y]) => [x * size, y * size] as const);
  const front = barrel.radius + 0.02;
  addPart(piece, createSlab(scale(plate), depth), flat(color), [0, 0, front]);
  for (const mark of marks) {
    const shape = createCutout(scale(mark));
    addDecal(piece, shape, flat(palette.ink), [0, 0, front + depth + 0.006]);
  }
}

/** Points to the right, to where everything would tip over. */
export function buildArrow(piece: Thing): void {
  const points = arrow.map(([x, y]) => [x * 0.3, y * 0.3] as const);
  addPart(piece, createSlab(points, 0.06), flat(signs.FALLS.color));
}

/** One meter from the origin upwards, to be stretched. */
export function buildRope(piece: Thing): void {
  const rope = createCylinder(0.032, 0.032, 1, 8);
  addPart(piece, rope, cel(palette.sand), [0, 0.5, 0]);
}
