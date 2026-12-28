import { type Bone, type Group, MathUtils } from "three";
import { getaway } from "../../../shared/minigames/getaway.ts";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCylinder,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";

/** One van is light and the other one is dark, not only in color. */
export interface VanPaint {
  readonly body: string;
  readonly dark: string;
  readonly stripe: string;
}
export const vanPaints: readonly [VanPaint, VanPaint] = [
  { body: "#e6d3a0", dark: "#b99d62", stripe: palette.rust },
  { body: "#3b3a5c", dark: "#2a2944", stripe: palette.teal },
];

/** Where somebody sits or stands, above the road. */
export const vanHeights = {
  DRIVER: 1.02,
  THROWER: 0.86,
  SWEEPER: 1.18,
} as const;

const wheelRadius = 0.34;
const stripes = createHazardStripes(1.7, 0.2, 9);

export interface VanMood {
  /** How far it drove, for its wheels. */
  readonly way: number;
  /** How quickly it turns, in radians per second. */
  readonly turn: number;
  /** From 0 to 1, how badly it was just hit. */
  readonly daze: number;
  /** How many pieces of ballast are left. */
  readonly stock: number;
  readonly beat: number;
}

/** A delivery van without a roof, and without papers. It looks to the south. */
export class Van {
  readonly body: Bone;
  readonly #wheels: readonly Bone[];
  readonly #stock: readonly Bone[];

  constructor(pieces: Pieces, paint: VanPaint) {
    const { stock } = getaway.ballast;
    const [body, ...others] = pieces.addLinked([
      (part) => buildBody(part, paint),
      ...[0, 1, 2, 3].map(() => buildWheel),
      ...Array.from({ length: stock }, (_, index) => (part: Group) => {
        if (index % 2 === 0) buildSmallCrate(part);
        else buildSmallBarrel(part);
      }),
    ]) as [Bone, ...Bone[]];
    this.body = body;
    this.#wheels = others.slice(0, 4);
    this.#stock = others.slice(4);
    body.add(...others);
    this.#wheels.forEach((wheel, index) => {
      const side = index % 2 === 0 ? -1 : 1;
      wheel.position.set(side * 0.84, wheelRadius, index < 2 ? 1.18 : -1.12);
      wheel.rotation.order = "YXZ";
    });
    // Along both sides of the bed, so that there is room for somebody between.
    this.#stock.forEach((piece, index) => {
      const side = index % 2 === 0 ? -1 : 1;
      const row = Math.floor(index / 2);
      piece.position.set(
        side * 0.62,
        1.05 + (row % 2) * 0.4,
        -0.62 - Math.floor(row / 2) * 0.52,
      );
      piece.rotation.y = index * 0.4;
    });
  }

  show({ way, turn, daze, stock, beat }: VanMood): void {
    const angle = way / wheelRadius;
    const steering = MathUtils.clamp(turn * 0.35, -0.5, 0.5);
    this.#wheels.forEach((wheel, index) => {
      wheel.rotation.x = angle;
      wheel.rotation.y = index < 2 ? steering : 0;
    });
    this.body.rotation.z =
      -turn * 0.05 +
      daze * 0.09 * Math.sin(beat * 24) +
      0.008 * Math.sin(beat * 33);
    this.body.rotation.x = daze * 0.05 + 0.007 * Math.sin(beat * 27);
    this.body.position.y = 0.02 * Math.abs(Math.sin(beat * 19)) + daze * 0.06;
    this.#stock.forEach((piece, index) => {
      piece.scale.setScalar(index < stock ? 1 : 0);
    });
  }
}

function buildBody(part: Group, { body, dark, stripe }: VanPaint): void {
  const paint = cel(body);
  const shade = cel(dark);
  const black = cel(palette.rubber);
  const iron = cel(palette.iron);
  addPart(part, createBox(1.72, 0.26, 3.7, 0.06), shade, [0, 0.5, 0]);
  // The bonnet, flat enough to stand on.
  addPart(part, createBox(1.7, 0.56, 1.05, 0.12), paint, [0, 0.86, 1.34]);
  addPart(part, createBox(1.2, 0.05, 0.7, 0.02), shade, [0, 1.15, 1.34]);
  for (const side of [-1, 1]) {
    // Doors, and the sides of the bed behind them.
    addPart(part, createBox(0.1, 0.62, 1.02, 0.04), paint, [
      side * 0.82,
      0.92,
      0.34,
    ]);
    addPart(part, createBox(0.09, 0.42, 1.72, 0.03), paint, [
      side * 0.83,
      0.88,
      -1.02,
    ]);
    addPart(part, createBox(0.12, 0.09, 3.3, 0.02), cel(stripe), [
      side * 0.85,
      0.74,
      -0.16,
    ]);
    const post = createBox(0.07, 0.62, 0.07, 0.02);
    addPart(part, post, iron, [side * 0.76, 1.42, 0.82]).rotation.x = -0.3;
    addPart(part, createBall(0.13, 14, 10), cel(palette.bone), [
      side * 0.62,
      0.86,
      1.84,
    ]);
    addDecal(part, createBall(0.1, 12, 8), flat(palette.lampCore), [
      side * 0.62,
      0.86,
      1.89,
    ]);
    const light = createBox(0.26, 0.16, 0.05, 0.02);
    addPart(part, light, flat("#ff4a2a"), [side * 0.66, 0.66, -1.88]);
    const arch = createBox(0.16, 0.12, 0.86, 0.04);
    for (const z of [1.18, -1.12]) {
      addPart(part, arch, shade, [side * 0.86, 0.74, z]);
    }
    addPart(part, createBox(0.24, 0.16, 0.06, 0.02), iron, [
      side * 1,
      1.3,
      0.78,
    ]);
  }
  addPart(part, createBox(1.6, 0.07, 0.07, 0.02), iron, [0, 1.72, 0.72]);
  addPart(part, createBox(1.66, 0.6, 0.09, 0.03), paint, [0, 0.98, -0.18]);
  addPart(
    part,
    createBox(1.62, 0.06, 1.66, 0.02),
    cel(palette.oldWood),
    [0, 0.8, -1.02],
  );
  addPart(part, createBox(1.4, 0.14, 0.5, 0.05), black, [0, 0.92, 0.34]);
  addPart(part, createBox(1.4, 0.5, 0.1, 0.04), black, [0, 1.16, 0.06]);
  const wheel = addPart(
    part,
    createRing(0.2, 0.03, 8, 18),
    cel(palette.ink),
    [0, 1.22, 0.82],
  );
  wheel.rotation.x = -0.6;
  for (const z of [1.92, -1.94]) {
    addPart(part, createBox(1.8, 0.18, 0.14, 0.04), iron, [0, 0.42, z]);
  }
  const sign = createPanel(1.5, 0.17);
  const back = addDecal(
    part,
    sign,
    cel("#ffffff", { drawing: stripes }),
    [0, 0.5, -1.86],
  );
  back.rotation.y = Math.PI;
  const plate = addDecal(
    part,
    createPanel(0.52, 0.17),
    flat(palette.bone),
    [0, 0.68, -1.86],
  );
  plate.rotation.y = Math.PI;
  for (const x of [-0.15, -0.05, 0.06, 0.16]) {
    const letter = createPanel(0.05, 0.09);
    const mark = addDecal(part, letter, flat(palette.ink), [x, 0.68, -1.867]);
    mark.rotation.y = Math.PI;
  }
  const exhaust = createCylinder(0.06, 0.06, 0.3, 10);
  addPart(part, exhaust, iron, [0.5, 0.36, -1.95]).rotation.x = Math.PI / 2;
}

function buildWheel(part: Group): void {
  const tire = createCylinder(wheelRadius, wheelRadius, 0.24, 24);
  addPart(part, tire, cel(palette.rubber)).rotation.z = Math.PI / 2;
  const hub = createCylinder(0.16, 0.16, 0.26, 14);
  addPart(part, hub, cel(palette.bone)).rotation.z = Math.PI / 2;
  for (const angle of [0, 2.1, 4.2]) {
    const nut = createBlock(0.27, 0.06, 0.06);
    addPart(part, nut, cel(palette.iron), [
      0,
      Math.cos(angle) * 0.1,
      Math.sin(angle) * 0.1,
    ]);
  }
}

function buildSmallCrate(part: Group): void {
  addPart(part, createBlock(0.38, 0.36, 0.38), cel(palette.plank));
  for (const y of [-0.1, 0.1]) {
    addPart(part, createBlock(0.41, 0.05, 0.41), cel(palette.darkPlank), [
      0,
      y,
      0,
    ]);
  }
}

function buildSmallBarrel(part: Group): void {
  addPart(part, createCylinder(0.19, 0.19, 0.4, 16), cel(palette.blue));
  for (const y of [-0.13, 0.13]) {
    const hoop = createCylinder(0.205, 0.205, 0.05, 16);
    addPart(part, hoop, cel(palette.darkTeal), [0, y, 0]);
  }
}
