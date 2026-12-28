import { stackSizes } from "../../../shared/minigames/barrel-stack.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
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

/** One half with a torn end at the origin, which reaches to the right. */
export function buildHalfBoard(piece: Thing): void {
  const { halfWidth, height } = board;
  for (let slat = 0; slat < 3; slat++) {
    const width = boardDepth / 3;
    const tear = 0.09 * ((slat * 2) % 3);
    const torn: readonly FlatPoint[] = [
      [tear, 0],
      [halfWidth, 0],
      [halfWidth, height],
      [tear + 0.14, height],
      [tear + 0.02, height * 0.62],
      [tear + 0.12, height * 0.4],
    ];
    const color = slat % 2 ? palette.palePlank : palette.plank;
    const place = [0, 0, (slat - 1.47) * width] as const;
    addPart(piece, createSlab(torn, width * 0.94), cel(color), place);
  }
}

/** Around the barrel somebody points at. */
export function buildCollar(piece: Thing, color: string): void {
  const paint = flat(color);
  const ring = createCylinder(
    barrel.radius + 0.035,
    barrel.radius + 0.035,
    0.1,
    26,
  );
  for (const share of [0.16, 0.84]) {
    addPart(piece, ring, paint, [0, share * barrel.height, 0]);
  }
  // The eye for the hook.
  const eye = createBlock(0.17, 0.17, 0.1);
  const front = barrel.radius + 0.06;
  addPart(piece, eye, cel(palette.acid), [0, barrel.height / 2, front]);
  addDecal(piece, createPanel(0.08, 0.08), flat(palette.ink), [
    0,
    barrel.height / 2,
    front + 0.056,
  ]);
}

/** One meter from the origin upwards, to be stretched. */
export function buildRope(piece: Thing): void {
  const rope = createCylinder(0.032, 0.032, 1, 8);
  addPart(piece, rope, cel(palette.sand), [0, 0.5, 0]);
}
